import type { DetectedField, DetectedFieldType } from '../../types';
import { isEditable, isVisible, hasExistingValue, isPasswordElement, isSensitiveElement, isAutofillSuppressedNonPassword } from './domSafety';

// Patterns that identify sensitive or security fields that MUST NEVER be autofilled
const SENSITIVE_PATTERNS = [
  /password/i,
  /\botp\b/i,
  /captcha/i,
  /token/i,
  /cvv/i,
  /credit[-_]?card/i,
  /pin\b/i,
  /secret/i,
  /two[-_]?factor/i,
  /authenticat(?:e|ion)/i,
];

// Patterns for legal declarations, consents and disclaimers that MUST NOT be auto-agreed
const DECLARATION_PATTERNS = [
  /\b(?:i\s+agree|agree\s+to|consent\s+to|terms\s*(?:and|&)\s*conditions|privacy\s*policy|terms\s*of\s*(?:service|use)|certify\s*that|affirm\s*that|disclaimer\b|declaration\b)\b/i,
];

// Ignore hidden internal ASP.NET / framework tokens
const IGNORED_INPUT_NAMES = [
  /__VIEWSTATE/i,
  /__VIEWSTATEGENERATOR/i,
  /__EVENTVALIDATION/i,
  /__EVENTTARGET/i,
  /__EVENTARGUMENT/i,
  /__SCROLLPOSITION/i,
  /__ASYNCPOST/i,
];

/**
 * Recursively queries DOM elements piercing open Shadow DOM roots,
 * strictly skipping AutoFillBot's own extension Shadow DOM host.
 */
export function queryDeep<T extends HTMLElement = HTMLElement>(
  root: Document | HTMLElement | ShadowRoot,
  selector: string
): T[] {
  // Never pierce into AutoFillBot's own UI host
  if (
    (root as HTMLElement).id === 'autofillbot-root-host' ||
    (root as any).host?.id === 'autofillbot-root-host'
  ) {
    return [];
  }

  const rawResults: T[] = Array.from(root.querySelectorAll<T>(selector));
  const results = rawResults.filter(el => {
    if (el.id?.startsWith('autofillbot-') || el.closest('#autofillbot-root-host')) {
      return false;
    }
    const rootNode = el.getRootNode() as ShadowRoot;
    if (rootNode && (rootNode as any).host?.id === 'autofillbot-root-host') {
      return false;
    }
    return true;
  });

  try {
    const all = root.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      const node = all[i];
      if (node.id === 'autofillbot-root-host') {
        continue; // Never pierce into AutoFillBot's own Shadow DOM
      }
      if (node.shadowRoot) {
        results.push(...queryDeep<T>(node.shadowRoot, selector));
      }
    }
  } catch {
    // Ignore restricted DOM access errors
  }
  return results;
}

/**
 * Inspect the visible DOM and return all recognizable form fields
 */
export function detectFormFields(root: Document | HTMLElement = document): DetectedField[] {
  const dialogs = queryDeep(root, '[role="dialog"][aria-modal="true"], dialog[open]').filter(isVisible);
  const scope = dialogs.at(-1) || root;
  const elements = queryDeep<HTMLElement>(
    scope,
    'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"], [role="listbox"], [role="radio"], [role="checkbox"], button[aria-haspopup="listbox"], [data-automation-id="textInput"], [data-automation-id="radio"], [data-automation-id="select"]'
  );

  const detected: DetectedField[] = [];

  elements.forEach((el, index) => {
    // Skip anything belonging to AutoFillBot's own UI components
    if (el.id?.startsWith('autofillbot-') || el.closest('#autofillbot-root-host')) {
      return;
    }
    const rootNode = el.getRootNode() as ShadowRoot;
    if (rootNode && (rootNode as any).host?.id === 'autofillbot-root-host') {
      return;
    }

    const tagName = el.tagName.toLowerCase();

    // Skip custom dropdown buttons or combobox wrappers if they wrap a native <select>
    if (tagName !== 'select' && (Array.from(el.querySelectorAll('select')).some(isVisible) || el.closest('select'))) {
      return;
    }

    const label = resolveFieldLabel(el);

    // 1. Skip hidden elements, hidden inputs, and password inputs (including revealed/autocomplete password fields)
    if (tagName === 'input') {
      const input = el as HTMLInputElement;
      if (input.type === 'hidden' || isPasswordElement(input, label)) return;
      if ((input.type === 'search' || input.getAttribute('role') === 'searchbox') && !input.closest('[role="combobox"]') && !input.hasAttribute('list')) return;
      if (input.type === 'submit' || input.type === 'button' || input.type === 'reset' || input.type === 'image') return;
      if (IGNORED_INPUT_NAMES.some(pattern => pattern.test(input.name || '') || pattern.test(input.id || ''))) return;
    }

    if (!isEditable(el, label)) return;
    // A searchable control and its wrapper represent one field.
    if (el.matches('[role="combobox"]') && el.querySelector('input, textarea')) return;
    if (el.matches('[role="listbox"]') && !el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby')) return;

    const fieldType = determineFieldType(el);
    const name = el.getAttribute('name') || '';
    const id = el.id || '';
    const placeholder = el.getAttribute('placeholder') || el.getAttribute('aria-placeholder') || '';
    const autocomplete = el.getAttribute('autocomplete') || '';
    const ariaLabel = el.getAttribute('aria-label') || '';
    const required = el.hasAttribute('required') || el.getAttribute('aria-required') === 'true';

    // Check sensitive / declaration: declarations only apply to checkboxes and radios
    const safeAutocomplete = isAutofillSuppressedNonPassword(el, label) ? '' : autocomplete;
    const combinedIdentifiers = `${name} ${id} ${label} ${placeholder} ${ariaLabel} ${safeAutocomplete}`;
    const isSensitive = isSensitiveElement(el, label) || SENSITIVE_PATTERNS.some(pat => pat.test(combinedIdentifiers));
    const isDeclaration =
      (fieldType === 'checkbox' || fieldType === 'radio') &&
      DECLARATION_PATTERNS.some(pat => pat.test(combinedIdentifiers));

    // Current value
    let currentValue: any = '';
    let options: Array<{ label: string; value: string }> | undefined = undefined;

    if (tagName === 'select') {
      const select = el as HTMLSelectElement;
      currentValue = select.value;
      options = Array.from(select.options).map(opt => ({
        label: opt.text.trim(),
        value: opt.value.trim(),
      }));
    } else if (tagName === 'input') {
      const input = el as HTMLInputElement;
      if (input.type === 'checkbox' || input.type === 'radio') {
        currentValue = input.checked;
      } else {
        currentValue = input.value;
      }

      // Check for <datalist>
      const listId = input.getAttribute('list');
      if (listId) {
        const datalist = (el.ownerDocument || document).querySelector(`datalist#${CSS.escape(listId)}`);
        if (datalist) {
          options = Array.from(datalist.querySelectorAll('option')).map(opt => ({
            label: (opt.label || opt.text || opt.value || '').trim(),
            value: (opt.value || opt.text || '').trim(),
          }));
        }
      }
    } else if (tagName === 'textarea') {
      currentValue = (el as HTMLTextAreaElement).value;
    } else if (el.getAttribute('contenteditable') === 'true' || (el as any).isContentEditable) {
      currentValue = el.textContent || '';
    } else if (el.getAttribute('role') === 'radio' || el.getAttribute('role') === 'checkbox') {
      currentValue = el.getAttribute('aria-checked') === 'true';
    } else if (el.getAttribute('role') === 'combobox' || el.getAttribute('role') === 'listbox') {
      const listbox = el.querySelector('[role="listbox"], ul') ||
        (el.getAttribute('aria-controls') ? (el.ownerDocument || document).querySelector(`#${CSS.escape(el.getAttribute('aria-controls')!)}`) : null);
      if (listbox) {
        options = Array.from(listbox.querySelectorAll('[role="option"], li')).map(opt => ({
          label: (opt.textContent || '').trim(),
          value: opt.getAttribute('data-value') || (opt.textContent || '').trim(),
        }));
      }
    }

    // Generate unique CSS selector
    const selector = generateUniqueSelector(el, index);

    detected.push({
      id: id || `autofillbot_field_${index}`,
      name,
      selector,
      type: fieldType,
      label,
      placeholder,
      autocomplete,
      ariaLabel,
      required,
      currentValue,
      hasValue: hasExistingValue(el),
      options,
      isSensitive: isSensitive || isDeclaration,
    });
  });

  return detected;
}

/**
 * Determine the unified DetectedFieldType
 */
function determineFieldType(el: HTMLElement): DetectedFieldType {
  const tagName = el.tagName.toLowerCase();
  if (tagName === 'textarea' || el.getAttribute('contenteditable') === 'true' || (el as any).isContentEditable) {
    return 'textarea';
  }
  if (tagName === 'select') return 'select';
  if (el.getAttribute('role') === 'combobox' || el.getAttribute('role') === 'listbox' || el.getAttribute('aria-haspopup') === 'listbox') {
    return 'select';
  }
  if (el.getAttribute('role') === 'radio') return 'radio';
  if (el.getAttribute('role') === 'checkbox') return 'checkbox';

  if (tagName === 'input') {
    if (el.getAttribute('list')) return 'select';
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    switch (type) {
      case 'email':
        return 'email';
      case 'tel':
      case 'phone':
        return 'tel';
      case 'number':
        return 'number';
      case 'date':
      case 'datetime-local':
      case 'month':
        return 'date';
      case 'radio':
        return 'radio';
      case 'checkbox':
        return 'checkbox';
      case 'file':
        return 'file';
      default:
        return 'text';
    }
  }

  return 'text';
}

/**
 * Resolve human-readable label using comprehensive DOM heuristics
 */
export function resolveFieldLabel(el: HTMLElement): string {
  if (!el || typeof el.getAttribute !== 'function') return 'Unlabeled Field';
  const rawRoot = typeof el.getRootNode === 'function' ? el.getRootNode() : el.ownerDocument;
  const getById = (id: string): HTMLElement | null => {
    if (!id) return null;
    if (rawRoot && typeof (rawRoot as Document).getElementById === 'function') {
      return (rawRoot as Document).getElementById(id);
    }
    return el.ownerDocument?.getElementById?.(id) || null;
  };
  const localRoot = (rawRoot && typeof (rawRoot as Document).querySelector === 'function'
    ? rawRoot
    : el.ownerDocument) as Document | ShadowRoot | null;
  if (el.matches('input[type="radio"], [role="radio"]')) {
    const group = el.closest('fieldset, [role="radiogroup"]');
    const legend = group?.querySelector('legend');
    if (legend?.textContent?.trim()) return cleanLabelText(legend.textContent);
    const groupIds = group?.getAttribute('aria-labelledby');
    const groupText = groupIds?.split(/\s+/).map(id => getById(id)?.textContent || '').join(' ').trim();
    if (groupText) return cleanLabelText(groupText);
    if (group?.getAttribute('aria-label')) return cleanLabelText(group.getAttribute('aria-label')!);
    const question = el.closest('.geS5n, [role="listitem"], [data-automation-id="questionItem"]');
    const heading = question?.querySelector('.M7eMe, [role="heading"], [data-automation-id="questionTitle"]');
    if (heading?.textContent?.trim()) return cleanLabelText(heading.textContent);
  }
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const text = labelledBy.split(/\s+/).map(id => getById(id)?.textContent || '').join(' ').trim();
    if (text) return cleanLabelText(text);
  }
  if (el.getAttribute('aria-label')) return cleanLabelText(el.getAttribute('aria-label')!);
  const explicitLabel = el.id && localRoot ? localRoot.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
  if (explicitLabel?.textContent?.trim()) return cleanLabelText(explicitLabel.textContent);
  if (el.matches('input[type="radio"], [role="radio"]')) {
    const group = el.closest('fieldset, [role="radiogroup"]');
    const legend = group?.querySelector('legend');
    if (legend?.textContent?.trim()) return cleanLabelText(legend.textContent);
  }
  // 1. Google Forms question container & header
  const gContainer = el.closest('.geS5n, [role="listitem"], .Qr7Oae, [data-item-id]');
  if (gContainer) {
    const gTitle = gContainer.querySelector('.M7eMe, [role="heading"], .HoFDfe, span.M7eMe');
    if (gTitle && gTitle.textContent?.trim()) {
      return cleanLabelText(gTitle.textContent);
    }
  }

  // 2. Microsoft Forms question container & header
  const msContainer = el.closest('[data-automation-id="questionItem"], .office-form-question, .question-container');
  if (msContainer) {
    const msTitle = msContainer.querySelector('[data-automation-id="questionTitle"], .question-title-box, .office-form-question-title');
    if (msTitle && msTitle.textContent?.trim()) {
      return cleanLabelText(msTitle.textContent);
    }
  }

  // 3. Workday, Greenhouse, Lever, Taleo question containers
  const atsContainer = el.closest('[data-automation-id="formField"], [data-automation-id*="field"], .field, .application-question, .formitem');
  if (atsContainer) {
    const atsLabel = atsContainer.querySelector('[data-automation-id="formLabel"], label[data-automation-id], .field-label, .application-label, span.label, label');
    if (atsLabel && atsLabel !== el && atsLabel.textContent?.trim()) {
      return cleanLabelText(atsLabel.textContent);
    }
  }

  // 4. Explicit <label for="id">
  if (el.id) {
    const doc = el.ownerDocument || document;
    const labelFor = doc.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (labelFor && labelFor.textContent?.trim()) {
      return cleanLabelText(labelFor.textContent);
    }
  }

  // 2. Parent <label>
  const parentLabel = el.closest('label');
  if (parentLabel && parentLabel.textContent?.trim()) {
    const clone = parentLabel.cloneNode(true) as HTMLElement;
    const innerInputs = clone.querySelectorAll('input, select, textarea');
    innerInputs.forEach(i => i.remove());
    if (clone.textContent?.trim()) {
      return cleanLabelText(clone.textContent);
    }
  }

  // 3. aria-label or aria-labelledby
  if (el.getAttribute('aria-label')) {
    return cleanLabelText(el.getAttribute('aria-label')!);
  }

  // 4. Fieldset <legend> (important for radio groups, checkboxes)
  const fieldset = el.closest('fieldset');
  if (fieldset) {
    const legend = fieldset.querySelector('legend');
    if (legend && legend.textContent?.trim()) {
      return cleanLabelText(legend.textContent);
    }
  }

  // 5. ASP.NET Web Forms table/grid layout heuristics (<td>Label:</td><td><input /></td>)
  const td = el.closest('td');
  if (td) {
    const prevTd = td.previousElementSibling;
    if (prevTd && prevTd.textContent?.trim()) {
      return cleanLabelText(prevTd.textContent);
    }
    const tr = td.closest('tr');
    if (tr) {
      const th = tr.querySelector('th');
      if (th && th.textContent?.trim()) {
        return cleanLabelText(th.textContent);
      }
    }
  }

  // 6. Preceding sibling label or span
  let sibling = el.previousElementSibling;
  while (sibling) {
    if (
      sibling.tagName.toLowerCase() === 'label' ||
      sibling.tagName.toLowerCase() === 'span' ||
      sibling.classList.contains('label') ||
      sibling.classList.contains('form-label')
    ) {
      if (sibling.textContent?.trim()) {
        return cleanLabelText(sibling.textContent);
      }
    }
    sibling = sibling.previousElementSibling;
  }

  // 7. Next sibling label or span (e.g. Bootstrap 5 / Tailwind / Material floating labels)
  let nextSibling = el.nextElementSibling;
  while (nextSibling) {
    if (
      nextSibling.tagName.toLowerCase() === 'label' ||
      nextSibling.tagName.toLowerCase() === 'span' ||
      nextSibling.classList.contains('label') ||
      nextSibling.classList.contains('form-label')
    ) {
      if (nextSibling.textContent?.trim()) {
        return cleanLabelText(nextSibling.textContent);
      }
    }
    nextSibling = nextSibling.nextElementSibling;
  }

  // 8. Form group container label (Bootstrap, Material UI, Tailwind forms)
  const formGroup = el.closest('.form-group, .field, .input-group, .form-row, .form-item, .MuiFormControl-root, div');
  if (formGroup) {
    const labelInside = formGroup.querySelector('label, .control-label, .form-label, .MuiFormLabel-root');
    if (labelInside && labelInside !== el && labelInside.textContent?.trim()) {
      return cleanLabelText(labelInside.textContent);
    }
  }

  // 9. Closest question container
  const questionContainer = el.closest('[data-question], [role="radiogroup"], .question, .form-question');
  if (questionContainer) {
    const qHeader = questionContainer.querySelector('.question-title, .question-text, h3, h4, legend, label');
    if (qHeader && qHeader.textContent?.trim()) {
      return cleanLabelText(qHeader.textContent);
    }
  }

  // 9b. Material-UI / Box wrapper typography labels (e.g. TurboHire renders <p>/<span> typography labels inside sibling MuiBox divs)
  if (el.closest('[class*="MuiInputBase-root"], [class*="MuiAutocomplete-root"], [class*="MuiBox-root"]')) {
    const startNode = el.closest('[class*="MuiAutocomplete-root"], [class*="MuiInputBase-root"]') || el;
    let container: HTMLElement | null = startNode.parentElement;
    for (let depth = 0; depth < 5 && container; depth++) {
      const tag = container.tagName.toLowerCase();
      if (tag === 'form' || tag === 'body' || tag === 'html' || container.getAttribute('role') === 'dialog') {
        break;
      }
      const fieldCount = container.querySelectorAll('input:not([type="hidden"]), textarea, select').length;
      if (fieldCount > 1) break;

      const labelNodes = Array.from(
        container.querySelectorAll<HTMLElement>(
          '[class*="MuiFormLabel-root"], [class*="MuiInputLabel-root"], [class*="MuiTypography-caption"], [class*="MuiTypography-body1"], [class*="MuiTypography-body2"], [class*="MuiTypography-subtitle"]'
        )
      ).filter(node => {
        if (node.contains(el) || el.contains(node)) return false;
        if (startNode.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) return false;
        const text = cleanLabelText(node.textContent || '');
        return text.length >= 2 && text.length <= 120;
      });

      if (labelNodes.length > 0) {
        const cleaned = cleanLabelText(labelNodes[labelNodes.length - 1].textContent || '');
        if (cleaned) return cleaned;
      }
      container = container.parentElement;
    }
  }

  // 10. data-label or title attribute
  const dataLabel = el.getAttribute('data-label') || el.getAttribute('data-placeholder');
  if (dataLabel && dataLabel.trim()) {
    return cleanLabelText(dataLabel);
  }

  const titleAttr = el.getAttribute('title');
  if (titleAttr && titleAttr.trim()) {
    return cleanLabelText(titleAttr);
  }

  // 11. Placeholder
  const placeholder = el.getAttribute('placeholder') || el.getAttribute('aria-placeholder');
  if (placeholder && placeholder.trim()) {
    return cleanLabelText(placeholder);
  }

  // 12. Name or ID attribute as fallback
  const name = el.getAttribute('name');
  if (name && name.trim()) {
    return formatIdentifierAsLabel(name);
  }

  if (el.id && el.id.trim()) {
    return formatIdentifierAsLabel(el.id);
  }

  return 'Unlabeled Field';
}

function cleanLabelText(text: string): string {
  return text
    .replace(/[*:]/g, '') // Remove asterisks and colons
    .replace(/\s+/g, ' ')
    .trim();
}

function formatIdentifierAsLabel(id: string): string {
  const cleanId = (id.split('$').pop() || id).replace(/^.*_(?=(?:txt|ddl|lbl|chk|rdo)[A-Z])/, '');
  return cleanId
    .replace(/^txt|^ddl|^lbl|^chk|^rdo/i, '')
    .replace(/([A-Z])/g, ' $1')
    .replace(/[-_]/g, ' ')
    .trim();
}

export function generateUniqueSelector(el: HTMLElement, _index: number = 0): string {
  const tree = el.getRootNode();
  const local = generateLocalSelector(el);
  if (tree instanceof ShadowRoot) return `${generateUniqueSelector(tree.host as HTMLElement)} >>> ${local}`;
  return local;
}

function generateLocalSelector(el: HTMLElement): string {
  const doc = el.getRootNode() as Document | ShadowRoot;

  // 1. Explicit ID if unique
  if (el.id) {
    const idSel = `#${CSS.escape(el.id)}`;
    try {
      if (doc.querySelectorAll(idSel).length === 1) return idSel;
    } catch {}
  }

  // 2. data-automation-id if unique
  if (el.getAttribute('data-automation-id')) {
    const autoId = el.getAttribute('data-automation-id')!;
    const autoSel = `[data-automation-id="${CSS.escape(autoId)}"]`;
    try {
      if (doc.querySelectorAll(autoSel).length === 1) return autoSel;
    } catch {}
  }

  // 3. data-testid if unique
  if (el.getAttribute('data-testid')) {
    const testId = el.getAttribute('data-testid')!;
    const testSel = `[data-testid="${CSS.escape(testId)}"]`;
    try {
      if (doc.querySelectorAll(testSel).length === 1) return testSel;
    } catch {}
  }

  // 3b. data_testid (underscore variant used by TurboHire and similar portals) if unique
  if (el.getAttribute('data_testid')) {
    const testId = el.getAttribute('data_testid')!;
    const testSel = `[data_testid="${CSS.escape(testId)}"]`;
    try {
      if (doc.querySelectorAll(testSel).length === 1) return testSel;
    } catch {}
  }

  // 4. Role radio or checkbox: check uniqueness and scope to container if duplicated
  const role = el.getAttribute('role');
  if (role === 'radio' || role === 'checkbox') {
    const dataVal = el.getAttribute('data-value') || el.getAttribute('aria-label') || (el as HTMLInputElement).value;
    if (dataVal) {
      const basicSel = `[role="${role}"][data-value="${CSS.escape(dataVal)}"]`;
      try {
        if (doc.querySelectorAll(basicSel).length === 1) return basicSel;
      } catch {}

      // Scope inside question container
      const container = el.closest('[data-item-id], [data-automation-id="questionItem"], .geS5n, [role="radiogroup"], fieldset, .office-form-question, .form-group');
      if (container) {
        let containerSel = '';
        if (container.id) containerSel = `#${CSS.escape(container.id)}`;
        else if (container.getAttribute('data-item-id')) containerSel = `[data-item-id="${CSS.escape(container.getAttribute('data-item-id')!)}"]`;
        else if (container.getAttribute('data-automation-id')) containerSel = `[data-automation-id="${CSS.escape(container.getAttribute('data-automation-id')!)}"]`;

        if (containerSel) {
          const scopedSel = `${containerSel} [role="${role}"][data-value="${CSS.escape(dataVal)}"]`;
          try {
            if (doc.querySelectorAll(scopedSel).length === 1) return scopedSel;
          } catch {}
        }
      }
    }
  }

  const tagName = el.tagName.toLowerCase();
  const name = el.getAttribute('name');

  // 5. Input radio / checkbox with name & value
  if (tagName === 'input') {
    const input = el as HTMLInputElement;
    const type = (input.type || 'text').toLowerCase();
    if ((type === 'radio' || type === 'checkbox') && name && input.value) {
      const typedSel = `input[type="${type}"][name="${CSS.escape(name)}"][value="${CSS.escape(input.value)}"]`;
      try {
        if (doc.querySelectorAll(typedSel).length === 1) return typedSel;
      } catch {}
    }
  }

  // 6. Name attribute if unique
  if (name) {
    const nameSel = `${tagName}[name="${CSS.escape(name)}"]`;
    try {
      if (doc.querySelectorAll(nameSel).length === 1) return nameSel;
    } catch {}
  }

  // 7. Generate hierarchy-aware selector with nth-of-type
  let current: HTMLElement | null = el;
  const path: string[] = [];

  while (current && current !== el.ownerDocument.body && current !== el.ownerDocument.documentElement) {
    let segment = current.tagName.toLowerCase();
    if (current.id && doc.querySelectorAll(`#${CSS.escape(current.id)}`).length === 1) {
      segment = `#${CSS.escape(current.id)}`;
      path.unshift(segment);
      break;
    } else {
      const parent = current.parentElement || (current.parentNode instanceof ShadowRoot ? current.parentNode : null);
      if (parent) {
        const siblings = Array.from(parent.children).filter(c => c.tagName.toLowerCase() === current!.tagName.toLowerCase());
        if (siblings.length > 1) {
          const idx = siblings.indexOf(current);
          segment += `:nth-of-type(${idx + 1})`;
        }
      }
      path.unshift(segment);
    }
    current = current.parentElement;
  }

  const generated = path.join(' > ');
  if (generated) return generated;

  return tagName;
}
