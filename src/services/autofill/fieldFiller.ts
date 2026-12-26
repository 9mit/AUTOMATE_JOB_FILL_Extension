import type { FieldMapping, AutofillSummary } from '../../types';
import { findBestOptionIndex, findBestOptionIndices } from './dropdownMatcher';
import { queryDeep, resolveFieldLabel } from './fieldDetector';
import { hasExistingValue, isEditable, isSensitiveElement, isAutofillSuppressedNonPassword, isVisible, nativeRadioGroup, resolveField, composedParent, type FormRoot } from './domSafety';

export interface FillOptions {
  overwriteExisting?: boolean;
  /** Checked before each write and after every asynchronous boundary. */
  isCurrent?: () => boolean;
  /** Only explicitly supplied files may be attached; a filename is insufficient. */
  files?: Record<string, File>;
}

const written = new WeakMap<HTMLElement, string>();
const writtenDisplay = new WeakMap<HTMLElement, string>();
const touched = new WeakSet<HTMLElement>();
const autofillDispatching = new WeakSet<HTMLElement>();
const observedDocuments = new WeakSet<Document>();
const activeFills = new WeakMap<FormRoot, Promise<AutofillSummary>>();

export function isElementAutofillDispatching(el: HTMLElement): boolean {
  return autofillDispatching.has(el);
}

export function wasAutofilledWithSameValue(el: HTMLElement, currentValue: unknown, displayValue?: string): boolean {
  if (!written.has(el) || touched.has(el)) return false;
  const wVal = (written.get(el) || '').trim();
  const cVal = String(currentValue ?? '').trim();
  if (wVal === cVal) return true;
  if (displayValue !== undefined && writtenDisplay.has(el)) {
    return (writtenDisplay.get(el) || '').trim() === displayValue.trim();
  }
  return false;
}

export function observeUserEdits(doc: Document): void {
  if (observedDocuments.has(doc)) return;
  observedDocuments.add(doc);
  const remember = (event: Event) => {
    if (!event.isTrusted) return;
    const target = event.composedPath()[0];
    if (target instanceof HTMLElement) touched.add(target);
  };
  doc.addEventListener('input', remember, true);
  doc.addEventListener('change', remember, true);
}

export function dispatchFieldEvents(el: HTMLElement): void {
  autofillDispatching.add(el);
  try {
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    el.dispatchEvent(new FocusEvent('blur', { composed: true }));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
  } finally {
    autofillDispatching.delete(el);
  }
}

function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): void {
  const win = el.ownerDocument.defaultView!;
  const proto = el.tagName === 'INPUT' ? win.HTMLInputElement.prototype
    : el.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement.prototype : win.HTMLSelectElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
}

function safeClick(el: HTMLElement, extraLabel?: string): boolean {
  if (!isEditable(el, extraLabel) || el.closest('a[href]') || el.matches('button[type="reset"]')) return false;
  // Some libraries omit type=button on dropdown triggers. Cancel native form submission.
  if (el.tagName === 'BUTTON' && (el as HTMLButtonElement).type === 'submit') {
    el.addEventListener('click', event => event.preventDefault(), { capture: true, once: true });
  }
  autofillDispatching.add(el);
  try {
    el.click();
  } finally {
    autofillDispatching.delete(el);
  }
  return true;
}

const PATTERN_REGEX_FLAG = (() => {
  try {
    new RegExp('', 'v');
    return 'v';
  } catch {
    return 'u';
  }
})();

function sanitizeProbePattern(probe: HTMLInputElement): void {
  if (!probe.hasAttribute('pattern')) return;
  const rawPattern = probe.getAttribute('pattern');
  if (!rawPattern) return;
  try {
    new RegExp(`^(?:${rawPattern})$`, PATTERN_REGEX_FLAG);
  } catch {
    // Per HTML spec, an uncompilable pattern attribute is ignored for constraint
    // validation. Strip it on the off-DOM probe so Chromium does not emit or
    // throw a SyntaxError when reading ValidityState.valid.
    probe.removeAttribute('pattern');
  }
}

function isCustomSelect(el: HTMLElement): boolean {
  return el.tagName !== 'SELECT' && (el.matches('[role="combobox"], [role="listbox"], [aria-haspopup="listbox"], [data-automation-id="select"]') ||
    !!el.closest('[role="combobox"]'));
}

async function fillCustomSelect(el: HTMLElement, value: unknown, label: string, current: () => boolean): Promise<boolean> {
  const trigger = el.closest<HTMLElement>('[role="combobox"]') || el;
  const tree = trigger.getRootNode() as FormRoot;
  const getList = () => {
    const ids = (el.getAttribute('aria-controls') || el.getAttribute('aria-owns') || trigger.getAttribute('aria-controls') || trigger.getAttribute('aria-owns') || '').split(/\s+/).filter(Boolean);
    if (el.id) ids.push(`${el.id}-popup`);
    for (const id of ids) {
      const list = tree.querySelector<HTMLElement>(`#${CSS.escape(id)}`) ||
        el.ownerDocument?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
      if (list && isVisible(list)) return list;
    }
    const local = trigger.matches('[role="listbox"]') ? trigger : trigger.querySelector<HTMLElement>('[role="listbox"], ul, .ms-Dropdown-items');
    if (local && isVisible(local)) return local;
    if (trigger.getAttribute('aria-expanded') === 'true' || el.getAttribute('aria-expanded') === 'true') {
      const portal = el.ownerDocument?.querySelectorAll<HTMLElement>('[class*="MuiAutocomplete-popper"] [role="listbox"], [role="presentation"] [role="listbox"]');
      if (portal) {
        const visible = Array.from(portal).filter(isVisible);
        if (visible.length === 1) return visible[0];
      }
    }
    return null;
  };
  if (!current()) return false;
  if (!getList()) {
    if (el.tagName === 'INPUT' && el !== trigger) {
      try { (el as HTMLInputElement).focus(); } catch {}
      if (!safeClick(el, label)) return false;
    } else if (!safeClick(trigger, label)) {
      return false;
    }
  }
  const search = el.tagName === 'INPUT' ? el as HTMLInputElement : trigger.querySelector<HTMLInputElement>('input');
  const original = search?.value || '';
  let searched = false;
  for (let attempt = 0; attempt < 12; attempt++) {
    if (!current() || !isEditable(el, label)) return false;
    const list = getList();
    const items = list ? Array.from(list.querySelectorAll<HTMLElement>('[role="option"], li, .ms-Dropdown-item')).filter(item => isEditable(item)) : [];
    const index = findBestOptionIndex(items.map(item => ({ label: item.textContent?.trim() || '', value: item.getAttribute('data-value') || item.textContent?.trim() || '' })), value, label);
    if (index >= 0 && current()) {
      const before = trigger.textContent;
      const beforeVal = search?.value;
      if (!safeClick(items[index])) return false;
      await new Promise(resolve => setTimeout(resolve, 0));
      if (!current()) return false;
      // The component owns its selection state; a click alone is not proof of success.
      if (
        items[index].getAttribute('aria-selected') === 'true' ||
        !items[index].isConnected ||
        !isVisible(items[index]) ||
        trigger.textContent !== before ||
        (search && search.value !== beforeVal)
      ) {
        dispatchFieldEvents(el);
        return true;
      }
      break;
    }
    if (search && !searched && !touched.has(search)) {
      setValue(search, String(value));
      search.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      searched = true;
    }
    await new Promise(resolve => setTimeout(resolve, 75));
  }
  // Restore only our temporary query, never a candidate edit or a new step's input.
  if (search && searched && current() && !touched.has(search) && search.value === String(value)) {
    setValue(search, original);
    search.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }
  return false;
}

/** Non-destructive writes shared by fast fill, preview and explicit restoration. */
export function fillFormFields(mappings: FieldMapping[], root: FormRoot = document, options: FillOptions = {}): Promise<AutofillSummary> {
  const previous = activeFills.get(root) || Promise.resolve();
  const pending = previous.catch(() => {}).then(() => applyFormFields(mappings, root, options));
  activeFills.set(root, pending);
  void pending.finally(() => { if (activeFills.get(root) === pending) activeFills.delete(root); }).catch(() => {});
  return pending;
}

async function applyFormFields(mappings: FieldMapping[], root: FormRoot, options: FillOptions): Promise<AutofillSummary> {
  observeUserEdits(root.ownerDocument || root as Document);
  const summary: AutofillSummary = { totalDetected: mappings.length, filled: 0, skipped: 0, unresolved: 0, details: mappings };
  const current = options.isCurrent || (() => true);
  const dialogs = queryDeep(root, '[role="dialog"][aria-modal="true"], dialog[open]').filter(isVisible);
  const dialog = dialogs.at(-1);
  for (const mapping of mappings) {
    const value = mapping.mappedValue;
    const el = resolveField(root, mapping.selector);
    const skip = () => { mapping.status = 'skipped'; summary.skipped++; };
    if (!current() || mapping.status === 'skipped' || mapping.confidence === 'LOW' || value == null || String(value).trim() === '' || !el || !isEditable(el, mapping.fieldLabel)) { skip(); continue; }
    if (mapping.expectedLabel !== undefined && resolveFieldLabel(el) !== mapping.expectedLabel) { skip(); continue; }
    if (dialog) {
      let node: HTMLElement | null = el;
      while (node && node !== dialog) node = composedParent(node);
      if (!node) { skip(); continue; }
    }
    if (!options.overwriteExisting && (hasExistingValue(el) || touched.has(el) || written.has(el))) { skip(); continue; }
    // Country/state changes commonly erase dependent address fields in ATS applications.
    // If a candidate has already answered those, leave the controlling field for review.
    const dependentPattern = /\bcountry\b/i.test(mapping.fieldLabel) ? /\b(state|province|city|postal|zip)\b/i
      : /\b(state|province)\b/i.test(mapping.fieldLabel) ? /\bcity\b/i : null;
    if (!options.overwriteExisting && dependentPattern && (el.tagName === 'SELECT' || isCustomSelect(el)) &&
      queryDeep(root, 'input, select, [role="combobox"]').some(other => other !== el && isEditable(other) &&
        other.closest('form') === el.closest('form') && dependentPattern.test(resolveFieldLabel(other)) && hasExistingValue(other))) { skip(); continue; }
    const safeAutocomplete = isAutofillSuppressedNonPassword(el, mapping.fieldLabel) ? '' : (el.getAttribute('autocomplete') || '');
    const identifiers = `${mapping.fieldLabel} ${el.id} ${el.getAttribute('name') || ''} ${safeAutocomplete}`;
    if (isSensitiveElement(el, mapping.fieldLabel) ||
      /password|captcha|\botp\b|\btoken\b|\bcvv\b|credit.?card|\bsecret\b/i.test(identifiers) ||
      (el.matches('[type="checkbox"], [role="checkbox"], [type="radio"], [role="radio"]') && /\bagree\b|\bconsent\b|\bterms\b|\bcertify\b|privacy\s*policy/i.test(identifiers))) { skip(); continue; }
    let success = false;
    try {
      if (isCustomSelect(el)) {
        success = await fillCustomSelect(el, value, mapping.fieldLabel, () => current() && !touched.has(el) &&
          (mapping.expectedLabel === undefined || resolveFieldLabel(el) === mapping.expectedLabel));
      } else if (el.tagName === 'INPUT') {
        const input = el as HTMLInputElement;
        if (input.type === 'file') {
          const file = options.files?.[mapping.selector];
          if (!file || typeof DataTransfer === 'undefined') { skip(); continue; }
          const accepted = input.accept.split(',').map(v => v.trim()).filter(Boolean);
          if (accepted.length && !accepted.some(v => v.startsWith('.') ? file.name.toLowerCase().endsWith(v.toLowerCase()) : v.endsWith('/*') ? file.type.startsWith(v.slice(0, -1)) : file.type === v)) { skip(); continue; }
          const transfer = new DataTransfer(); transfer.items.add(file); input.files = transfer.files;
          success = input.files.length === 1;
        } else if (input.type === 'radio') {
          const group = nativeRadioGroup(input).filter(item => isEditable(item));
          const index = findBestOptionIndex(group.map(r => ({ value: r.value, label: Array.from(r.labels || []).map(l => l.textContent).join(' ') || r.getAttribute('aria-label') || r.value })), value, mapping.fieldLabel);
          if (index >= 0) success = safeClick(group[index]) && group[index].checked;
        } else if (input.type === 'checkbox') {
          const choices = Array.isArray(value) ? value : String(value).split(/[,;\n|]/);
          const check = value === true || /^(yes|true|1)$/i.test(String(value)) || choices.some(v => String(v).trim().toLowerCase() === input.value.toLowerCase());
          if (input.checked !== check) success = safeClick(input) && input.checked === check;
        } else {
          let text = String(value);
          const datalist = input.list;
          if (datalist) {
            const index = findBestOptionIndex(Array.from(datalist.options).map(o => ({ value: o.value, label: o.label || o.value })), value, mapping.fieldLabel);
            if (index < 0) { skip(); continue; }
            text = datalist.options[index].value;
          }
          // Validate off-DOM so malformed dates/numbers cannot clear live values.
          const probe = input.cloneNode() as HTMLInputElement;
          sanitizeProbePattern(probe);
          probe.value = text;
          if (probe.value !== text || !probe.validity.valid || (input.maxLength >= 0 && text.length > input.maxLength)) { skip(); continue; }
          setValue(input, text); success = input.value === text;
        }
      } else if (el.tagName === 'TEXTAREA') {
        const input = el as HTMLTextAreaElement;
        if (input.maxLength >= 0 && String(value).length > input.maxLength) { skip(); continue; }
        setValue(input, String(value)); success = input.value === String(value);
      } else if (el.tagName === 'SELECT') {
        const select = el as HTMLSelectElement;
        const indices = select.multiple ? findBestOptionIndices(select.options, value, mapping.fieldLabel) : [findBestOptionIndex(select.options, value, mapping.fieldLabel)];
        if (indices.length && indices.every(i => i >= 0 && !select.options[i].disabled && !select.options[i].closest('optgroup[disabled]'))) {
          if (select.multiple) Array.from(select.options).forEach((o, i) => { o.selected = indices.includes(i); });
          else setValue(select, select.options[indices[0]].value);
          success = true;
        }
      } else if (el.matches('[contenteditable="true"], [role="textbox"]')) {
        if (!el.matches('[contenteditable="true"]')) { skip(); continue; }
        el.textContent = String(value); success = true;
      } else if (el.getAttribute('role') === 'radio') {
        const group = el.closest('[role="radiogroup"], fieldset, [data-item-id], [data-automation-id="questionItem"]') || el.parentElement;
        const radios = Array.from(group?.querySelectorAll<HTMLElement>('[role="radio"]') || [el]).filter(item => isEditable(item));
        const index = findBestOptionIndex(radios.map(r => ({ label: r.getAttribute('aria-label') || r.textContent || '', value: r.getAttribute('data-value') || r.getAttribute('aria-label') || r.textContent || '' })), value, mapping.fieldLabel);
        if (index >= 0) {
          safeClick(radios[index]);
          await Promise.resolve();
          success = radios[index].getAttribute('aria-checked') === 'true';
        }
      } else if (el.getAttribute('role') === 'checkbox') {
        const check = value === true || /^(yes|true|1)$/i.test(String(value)) || (Array.isArray(value) && value.some(v => String(v) === (el.getAttribute('data-value') || el.textContent?.trim())));
        if ((el.getAttribute('aria-checked') === 'true') !== check) {
          safeClick(el);
          await Promise.resolve();
          success = (el.getAttribute('aria-checked') === 'true') === check;
        }
      }
      if (success) {
        written.set(el, String(value));
        if (el.tagName === 'SELECT') {
          const sel = el as HTMLSelectElement;
          const optText = sel.selectedOptions?.[0]?.text?.trim() || sel.value;
          writtenDisplay.set(el, optText);
          written.set(el, sel.value);
        } else if (el.matches('input[type="radio"]')) {
          const group = nativeRadioGroup(el as HTMLInputElement);
          const checked = group.find(r => r.checked);
          for (const r of group) {
            written.set(r, String(value));
            if (checked) {
              const rLabel = Array.from(checked.labels || []).map(l => l.textContent?.trim()).filter(Boolean).join(' ') ||
                checked.getAttribute('aria-label') || checked.value;
              writtenDisplay.set(r, rLabel);
            }
          }
        } else if (el.getAttribute('role') === 'radio') {
          const group = el.closest('[role="radiogroup"], fieldset, [data-item-id], [data-automation-id="questionItem"]') || el.parentElement;
          const radios = Array.from(group?.querySelectorAll<HTMLElement>('[role="radio"]') || [el]);
          const checked = radios.find(r => r.getAttribute('aria-checked') === 'true');
          for (const r of radios) {
            written.set(r, String(value));
            if (checked) {
              writtenDisplay.set(r, (checked.getAttribute('aria-label') || checked.getAttribute('data-value') || checked.textContent || '').trim());
            }
          }
        } else if (el.matches('input[type="checkbox"]') || el.getAttribute('role') === 'checkbox') {
          const checked = el.matches('input[type="checkbox"]')
            ? (el as HTMLInputElement).checked
            : el.getAttribute('aria-checked') === 'true';
          written.set(el, String(checked));
          writtenDisplay.set(el, checked ? 'Yes' : 'No');
        } else {
          const currentDomVal = 'value' in el ? String((el as HTMLInputElement).value) : (el.textContent || '');
          writtenDisplay.set(el, currentDomVal);
        }
        if (!el.matches('input[type="radio"], input[type="checkbox"]') && !isCustomSelect(el)) dispatchFieldEvents(el);
        mapping.status = 'applied'; summary.filled++;
      } else { mapping.status = 'unresolved'; summary.unresolved++; }
    } catch {
      // Do not log candidate data or page-generated exception text.
      mapping.status = 'unresolved'; summary.unresolved++;
    }
  }
  return summary;
}
