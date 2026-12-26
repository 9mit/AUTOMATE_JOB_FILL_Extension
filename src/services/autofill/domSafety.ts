/** Shared by discovery and every write. No focus, navigation or page mutations. */
export type FormRoot = Document | HTMLElement | ShadowRoot;

// Tracks inputs that were ever observed as type="password" so "Show password"
// toggles (type="password" -> type="text") remain permanently blocked.
const passwordElements = new WeakSet<HTMLElement>();

const SENSITIVE_TEXT_REGEX =
  /password|pass[\s_-]?word|passwd|passcode|passphrase|\bpwd\b|(?:new|confirm|current|old|re[\s_-]?type|re[\s_-]?enter|login|account|verify|repeat)[\s_-]?pass\b|\botp\b|captcha|\btoken\b|\bcvv\b|\bcvc\b|credit[\s_-]?card|\bpin\b|secret|two[\s_-]?factor|\b2fa\b|\bmfa\b|security[\s_-]?code|verification[\s_-]?code|auth[\s_-]?code|authenticat(?:e|ion)/i;

const HARD_SENSITIVE_AUTOCOMPLETE_REGEX =
  /(?:^|\s)(?:current-password|one-time-code|cc-(?:number|csc|exp|exp-month|exp-year|type|name))(?:\s|$)/i;

const HARD_PASSWORD_AUTOCOMPLETE_REGEX =
  /(?:^|\s)current-password(?:\s|$)/i;

const NEW_PASSWORD_AUTOCOMPLETE_REGEX =
  /(?:^|\s)new-password(?:\s|$)/i;

const NON_PASSWORD_INPUT_TYPES = new Set([
  'email', 'tel', 'number', 'date', 'datetime-local', 'month', 'url', 'week',
]);

// Some React/Material-UI portals (such as TurboHire) set autocomplete="new-password" on
// non-password inputs to suppress browser autofill popups. Only bypass that specific
// token when the field was never observed as type="password", carries no sensitive
// identifiers, and is clearly a benign non-password application-form control.
const BENIGN_JOB_FIELD_REGEX =
  /\b(?:e-?mail|full\s*name|first\s*name|last\s*name|middle\s*name|given\s*name|family\s*name|surname|candidate\s*name|applicant\s*name|preferred\s*name|your\s*name|phone|mobile|contact|telephone|city|state|country|location|address|street|zip|postal|pincode|nationality|citizenship|degree|qualification|university|college|institute|institution|school|board|branch|major|stream|specialization|graduation|passing\s*year|cgpa|gpa|percentage|marks|grade|score|skills?|experience|years?|role|job\s*title|designation|position|company|employer|organization|salary|ctc|compensation|notice\s*period|joining|available|relocate|travel|workplace|shift|employment\s*type|linkedin|github|portfolio|website|url|twitter|dob|birth|gender|marital|languages?|certificat|project|internship|summary|bio|about\s*yourself|cover\s*letter|strengths|goals|reason\s*for\s*leaving|work\s*auth|visa|sponsorship|referral|source|resume|cv|department|industry|headline|domain|discipline|previous\s*job|current\s*job|education)\b/i;

function getOwnIdentifiers(el: HTMLElement, extraLabel?: string): string {
  const parts = [
    el.id || '',
    el.getAttribute('name') || '',
    el.getAttribute('aria-label') || '',
    el.getAttribute('placeholder') || '',
    el.getAttribute('aria-placeholder') || '',
    el.getAttribute('data-testid') || '',
    el.getAttribute('data-automation-id') || '',
    el.getAttribute('data-label') || '',
    el.getAttribute('title') || '',
    extraLabel || '',
  ];
  if (!extraLabel && el.ownerDocument) {
    if (el.id) {
      const root = el.getRootNode() as Document | ShadowRoot;
      const explicit = root.querySelector?.(`label[for="${CSS.escape(el.id)}"]`);
      if (explicit?.textContent) parts.push(explicit.textContent);
    }
    const parentLabel = el.closest?.('label');
    if (parentLabel?.textContent) parts.push(parentLabel.textContent);
  }
  return parts.join(' ');
}

export function isAutofillSuppressedNonPassword(el: HTMLElement | null | undefined, extraLabel?: string): boolean {
  if (!el || el.tagName?.toLowerCase() !== 'input') return false;
  if (passwordElements.has(el)) return false;
  const input = el as HTMLInputElement;
  const typeAttr = (input.getAttribute('type') || 'text').toLowerCase();
  const actualType = (input.type || 'text').toLowerCase();
  if (actualType === 'password' || typeAttr === 'password') return false;

  const autocomplete = input.getAttribute('autocomplete') || '';
  if (!NEW_PASSWORD_AUTOCOMPLETE_REGEX.test(autocomplete)) return false;
  if (HARD_SENSITIVE_AUTOCOMPLETE_REGEX.test(autocomplete)) return false;

  const identifiers = getOwnIdentifiers(el, extraLabel);
  if (isSensitiveText(identifiers)) return false;

  if (NON_PASSWORD_INPUT_TYPES.has(typeAttr) || NON_PASSWORD_INPUT_TYPES.has(actualType)) {
    return true;
  }

  if (
    el.closest('[role="combobox"]') ||
    el.getAttribute('aria-autocomplete') === 'list' ||
    el.getAttribute('aria-autocomplete') === 'both'
  ) {
    return true;
  }

  return BENIGN_JOB_FIELD_REGEX.test(identifiers);
}

export function markAsPasswordElement(el: HTMLElement | null | undefined): void {
  if (!el || el.tagName?.toLowerCase() !== 'input') return;
  const input = el as HTMLInputElement;
  const typeAttr = (input.getAttribute('type') || '').toLowerCase();
  const autocomplete = input.getAttribute('autocomplete') || '';
  if (input.type === 'password' || typeAttr === 'password' || HARD_PASSWORD_AUTOCOMPLETE_REGEX.test(autocomplete)) {
    passwordElements.add(el);
  }
}

export function isPasswordElement(el: HTMLElement | null | undefined, extraLabel?: string): boolean {
  if (!el) return false;
  if (passwordElements.has(el)) return true;
  if (el.tagName?.toLowerCase() === 'input') {
    const input = el as HTMLInputElement;
    const typeAttr = (input.getAttribute('type') || '').toLowerCase();
    const autocomplete = input.getAttribute('autocomplete') || '';
    if (input.type === 'password' || typeAttr === 'password' || HARD_PASSWORD_AUTOCOMPLETE_REGEX.test(autocomplete)) {
      passwordElements.add(el);
      return true;
    }
    if (NEW_PASSWORD_AUTOCOMPLETE_REGEX.test(autocomplete)) {
      return !isAutofillSuppressedNonPassword(el, extraLabel);
    }
  }
  return false;
}

export function isSensitiveText(text: string): boolean {
  if (!text) return false;
  const normalized = text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([a-zA-Z])(\d)/g, '$1 $2');
  return SENSITIVE_TEXT_REGEX.test(normalized);
}

export function isSensitiveElement(el: HTMLElement | null | undefined, extraLabel?: string): boolean {
  if (!el) return false;
  if (isPasswordElement(el, extraLabel)) return true;
  const autocomplete = el.getAttribute('autocomplete') || '';
  if (HARD_SENSITIVE_AUTOCOMPLETE_REGEX.test(autocomplete)) return true;
  const safeAutocomplete = isAutofillSuppressedNonPassword(el, extraLabel) ? '' : autocomplete;
  const identifiers = [
    el.id || '',
    el.getAttribute('name') || '',
    el.getAttribute('aria-label') || '',
    el.getAttribute('placeholder') || '',
    el.getAttribute('aria-placeholder') || '',
    safeAutocomplete,
    el.getAttribute('data-testid') || '',
    el.getAttribute('data-automation-id') || '',
    el.getAttribute('data-label') || '',
    el.getAttribute('title') || '',
    extraLabel || '',
  ].join(' ');
  return isSensitiveText(identifiers);
}

export function composedParent(el: HTMLElement): HTMLElement | null {
  return el.parentElement || ((el.getRootNode() as ShadowRoot).host as HTMLElement | undefined) || null;
}

export function isVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  for (let node: HTMLElement | null = el; node; node = composedParent(node)) {
    if (node.id === 'autofillbot-root-host' || node.hidden || node.hasAttribute('inert') || node.getAttribute('aria-hidden') === 'true') return false;
    const style = node.ownerDocument.defaultView?.getComputedStyle(node);
    if (style?.display === 'none' || style?.visibility === 'hidden' || style?.visibility === 'collapse' || style?.opacity === '0' || style?.contentVisibility === 'hidden') return false;
    if (node.tagName === 'DETAILS' && !node.hasAttribute('open') && !node.querySelector('summary')?.contains(el)) return false;
  }
  return true;
}

export function isEditable(el: HTMLElement, extraLabel?: string): boolean {
  if (!isVisible(el) || el.matches(':disabled, [readonly]')) return false;
  if (isPasswordElement(el, extraLabel)) return false;
  for (let node: HTMLElement | null = el; node; node = composedParent(node)) {
    if (node.getAttribute('aria-disabled') === 'true' || node.getAttribute('aria-readonly') === 'true') return false;
  }
  return !el.matches('input[type="hidden"], input[type="password"], input[type="submit"], input[type="reset"], input[type="button"], input[type="image"]');
}

export function isPlaceholder(text: string): boolean {
  return !text.trim() || /^(?:[-–—]+|(?:please\s+)?(?:select|choose)(?:\s+(?:an?|one|option|country|state|city|value|degree|gender|answer))?(?:\s*\.{3})?)$/i.test(text.trim());
}

export function nativeRadioGroup(el: HTMLInputElement): HTMLInputElement[] {
  if (!el.name) return [el];
  return Array.from((el.getRootNode() as FormRoot).querySelectorAll<HTMLInputElement>('input[type="radio"]'))
    .filter(other => other.name === el.name && other.form === el.form);
}

export function hasExistingValue(el: HTMLElement): boolean {
  if (el.tagName === 'INPUT') {
    const input = el as HTMLInputElement;
    if (input.type === 'radio') return nativeRadioGroup(input).some(r => r.checked);
    if (input.type === 'checkbox') return input.checked || input.indeterminate;
    if (input.type === 'file') return !!input.files?.length || !!input.value;
    if (input.matches('[role="combobox"]') || input.closest('[role="combobox"]')) {
      if (input.getAttribute('aria-valuetext')?.trim() || input.getAttribute('data-value')?.trim()) return true;
      const control = input.closest('[role="combobox"]')?.parentElement;
      if (control?.querySelector('[class*="singleValue"], [class*="multiValue"], [data-automation-id="selectedItem"]')) return true;
    }
    return input.value.trim() !== '';
  }
  if (el.tagName === 'SELECT') {
    return Array.from((el as HTMLSelectElement).selectedOptions).some(o => o.value !== '' && !isPlaceholder(o.text));
  }
  if (el.tagName === 'TEXTAREA') return (el as HTMLTextAreaElement).value.trim() !== '';
  if (el.getAttribute('role') === 'radio') {
    const group = el.closest('[role="radiogroup"], fieldset, [data-item-id], [data-automation-id="questionItem"]') || el.parentElement;
    return !!group?.querySelector('[role="radio"][aria-checked="true"]');
  }
  if (el.getAttribute('role') === 'checkbox') return ['true', 'mixed'].includes(el.getAttribute('aria-checked') || '');
  const input = el.querySelector<HTMLInputElement>('input');
  if (input?.value.trim()) return true;
  if (el.querySelector('[aria-selected="true"]')) return true;
  const value = el.getAttribute('aria-valuetext') || el.getAttribute('data-value');
  if (value && !isPlaceholder(value)) return true;
  // A closed custom select's text is its value. Do not confuse open option lists with a value.
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[role="listbox"], [role="option"], ul').forEach(n => n.remove());
  if (el.matches('[role="listbox"]')) return false;
  return !isPlaceholder(clone.textContent || '');
}

/** Shadow boundaries are explicit; ambiguous selectors never fall back to a different field. */
export function resolveField(root: FormRoot, selector: string): HTMLElement | null {
  try {
    const parts = selector.split(' >>> ');
    let scope: FormRoot = root;
    for (let i = 0; i < parts.length; i++) {
      const matches = scope.querySelectorAll<HTMLElement>(parts[i]);
      if (matches.length !== 1) return null;
      const el = matches[0];
      if (i === parts.length - 1) return el;
      if (!el.shadowRoot) return null;
      scope = el.shadowRoot;
    }
  } catch { /* Stale or malformed mapping. */ }
  return null;
}
