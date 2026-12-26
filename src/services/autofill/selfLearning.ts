import type { CandidateProfile, DetectedField, DetectedFieldType } from '../../types';
import { isEditable, isPlaceholder, isSensitiveElement, isSensitiveText, isAutofillSuppressedNonPassword, nativeRadioGroup, resolveField } from './domSafety';
import { detectFormFields, resolveFieldLabel } from './fieldDetector';
import { isElementAutofillDispatching, wasAutofilledWithSameValue } from './fieldFiller';
import { matchFieldsToProfile } from './fieldMatcher';
import type { LearnedProfileUpdates } from '../db';

const SENSITIVE_LEARN_REGEX =
  /password|\botp\b|captcha|\btoken\b|\bcvv\b|credit[-_]?card|\bpin\b|secret|two[-_]?factor|authenticat(?:e|ion)/i;

const DECLARATION_LEARN_REGEX =
  /\b(?:i\s+agree|agree\s+to|consent\s+to|terms\s*(?:and|&)\s*conditions|privacy\s*policy|terms\s*of\s*(?:service|use)|certify\s*that|affirm\s*that|disclaimer\b|declaration\b)\b/i;

const SEARCH_META_REGEX = /\b(?:search|query|filter|chat|prompt)\b/i;

const THIRD_PARTY_REGEX =
  /\b(?:manager|supervisor|emergency|reference|referee|friend|relative|spouse|father|mother|parent|guardian|colleague|employer\s+website)\b/i;

const WRITABLE_PERSONAL_KEYS = new Set([
  'fullName',
  'email',
  'phone',
  'dob',
  'gender',
  'address',
  'city',
  'state',
  'country',
  'pincode',
  'linkedinUrl',
  'githubUrl',
  'portfolioUrl',
]);

const WIZARD_PREFERENCE_KEYS = new Set([
  'preferredLocation',
  'willingToRelocate',
  'workplaceType',
  'preferredJobCategory',
  'shiftPreference',
  'willingToTravel',
  'currentSalary',
  'expectedSalary',
  'noticePeriodDays',
  'earliestJoiningDate',
]);

const MAX_LEARNED_VALUE_LENGTH = 4000;

function isValidLearnableLabel(label: string): boolean {
  const trimmed = (label || '').trim();
  if (trimmed.length < 2 || trimmed.length > 250) return false;
  if (
    trimmed === 'Unlabeled Field' ||
    trimmed === 'Form Question' ||
    trimmed === 'Field' ||
    trimmed === 'Select Field'
  ) {
    return false;
  }
  if (/[>[\]#{}]/.test(trimmed)) return false;
  return true;
}

function getRadioOptionLabel(radio: HTMLInputElement): string {
  const fromLabels = Array.from(radio.labels || [])
    .map(l => l.textContent?.trim() || '')
    .filter(Boolean)
    .join(' ');
  if (fromLabels) return fromLabels;
  const aria = radio.getAttribute('aria-label')?.trim();
  if (aria) return aria;
  const val = (radio.value || '').trim();
  if (val && val.toLowerCase() !== 'on') return val;
  return '';
}

function getCheckboxGroupLabel(checkbox: HTMLInputElement): string {
  const fromLabels = Array.from(checkbox.labels || [])
    .map(l => l.textContent?.trim() || '')
    .filter(Boolean)
    .join(' ');
  if (fromLabels) return fromLabels;
  return checkbox.getAttribute('aria-label')?.trim() || checkbox.value || '';
}

export function extractUserAnswerFromElement(
  el: HTMLElement,
  options: { explicitInteraction?: boolean } = {}
): { value: string; rawValue: string; fieldType: DetectedFieldType } | null {
  if (!el || !el.isConnected) return null;
  if (el.id?.startsWith('autofillbot-') || el.closest('#autofillbot-root-host')) return null;
  const label = resolveFieldLabel(el);
  if (!isEditable(el, label)) return null;
  if (isElementAutofillDispatching(el)) return null;

  const tagName = el.tagName.toLowerCase();
  const safeAutocomplete = isAutofillSuppressedNonPassword(el, label) ? '' : (el.getAttribute('autocomplete') || '');
  const meta = `${el.id} ${el.getAttribute('name') || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('placeholder') || ''} ${safeAutocomplete}`;
  if (isSensitiveElement(el, label) || SENSITIVE_LEARN_REGEX.test(meta)) return null;
  if (el.getAttribute('role') === 'searchbox' || (SEARCH_META_REGEX.test(meta) && !el.closest('[role="combobox"]'))) {
    return null;
  }

  if (tagName === 'select') {
    const select = el as HTMLSelectElement;
    if (select.multiple) {
      const selectedLabels = Array.from(select.selectedOptions)
        .filter(opt => opt.value !== '' && !isPlaceholder(opt.text))
        .map(opt => (opt.text || opt.value).trim())
        .filter(Boolean);
      if (selectedLabels.length === 0) return null;
      const joined = selectedLabels.join(', ');
      return { value: joined, rawValue: select.value, fieldType: 'select' };
    }
    const selectedOpt = select.selectedOptions?.[0] || select.options?.[select.selectedIndex];
    if (!selectedOpt) return null;
    const rawVal = (select.value || '').trim();
    const optLabel = (selectedOpt.text || '').trim();
    if (!rawVal && isPlaceholder(optLabel)) return null;
    if (isPlaceholder(optLabel) && isPlaceholder(rawVal)) return null;
    const chosen = optLabel && !isPlaceholder(optLabel) ? optLabel : rawVal;
    if (!chosen) return null;
    return { value: chosen, rawValue: rawVal, fieldType: 'select' };
  }

  if (tagName === 'input') {
    const input = el as HTMLInputElement;
    const type = (input.type || 'text').toLowerCase();
    if (['hidden', 'password', 'file', 'submit', 'button', 'reset', 'image', 'search'].includes(type) && !input.closest('[role="combobox"]')) {
      return null;
    }

    if (type === 'radio') {
      const group = nativeRadioGroup(input);
      const checked = group.find(r => r.checked);
      if (!checked) return null;
      const radioText = getRadioOptionLabel(checked);
      if (!radioText) return null;
      return { value: radioText, rawValue: checked.value, fieldType: 'radio' };
    }

    if (type === 'checkbox') {
      const group = input.name
        ? Array.from((input.getRootNode() as Document | ShadowRoot).querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
            .filter(other => other.name === input.name && other.form === input.form)
        : [input];
      if (group.length > 1) {
        const checkedLabels = group.filter(c => c.checked).map(getCheckboxGroupLabel).filter(Boolean);
        if (checkedLabels.length === 0) return null;
        const joined = checkedLabels.join(', ');
        return { value: joined, rawValue: joined, fieldType: 'checkbox' };
      }
      if (!input.checked && !options.explicitInteraction) return null;
      const boolStr = input.checked ? 'Yes' : 'No';
      return { value: boolStr, rawValue: String(input.checked), fieldType: 'checkbox' };
    }

    const val = (input.value || '').trim();
    if (!val || val.length > MAX_LEARNED_VALUE_LENGTH || isPlaceholder(val)) return null;
    const mappedType: DetectedFieldType =
      type === 'email' ? 'email'
      : type === 'tel' || type === 'phone' ? 'tel'
      : type === 'number' ? 'number'
      : type === 'date' || type === 'month' || type === 'datetime-local' ? 'date'
      : 'text';
    return { value: val, rawValue: input.value, fieldType: mappedType };
  }

  if (tagName === 'textarea') {
    const val = ((el as HTMLTextAreaElement).value || '').trim();
    if (!val || val.length > MAX_LEARNED_VALUE_LENGTH || isPlaceholder(val)) return null;
    return { value: val, rawValue: (el as HTMLTextAreaElement).value, fieldType: 'textarea' };
  }

  if (el.getAttribute('role') === 'radio') {
    const group = el.closest('[role="radiogroup"], fieldset, [data-item-id], [data-automation-id="questionItem"]') || el.parentElement;
    const checked = group?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]') ||
      (el.getAttribute('aria-checked') === 'true' ? el : null);
    if (!checked) return null;
    const val = (checked.getAttribute('aria-label') || checked.getAttribute('data-value') || checked.textContent || '').trim();
    if (!val || isPlaceholder(val)) return null;
    return { value: val, rawValue: val, fieldType: 'radio' };
  }

  if (el.getAttribute('role') === 'checkbox') {
    const isChecked = el.getAttribute('aria-checked') === 'true';
    if (!isChecked && !options.explicitInteraction) return null;
    const boolStr = isChecked ? 'Yes' : 'No';
    return { value: boolStr, rawValue: String(isChecked), fieldType: 'checkbox' };
  }

  if (el.matches('[contenteditable="true"], [role="textbox"]')) {
    const val = (el.textContent || '').trim();
    if (!val || val.length > MAX_LEARNED_VALUE_LENGTH || isPlaceholder(val)) return null;
    return { value: val, rawValue: val, fieldType: 'textarea' };
  }

  if (el.matches('[role="combobox"], [role="listbox"], [aria-haspopup="listbox"], [data-automation-id="select"]')) {
    const input = el.querySelector<HTMLInputElement>('input');
    const val = (input?.value || el.getAttribute('aria-valuetext') || el.getAttribute('data-value') || el.textContent || '').trim();
    if (!val || val.length > MAX_LEARNED_VALUE_LENGTH || isPlaceholder(val)) return null;
    return { value: val, rawValue: val, fieldType: 'select' };
  }

  return null;
}

function isLearnableField(el: HTMLElement, label: string, rawValue: string, displayValue: string, fieldType: DetectedFieldType): boolean {
  if (!isValidLearnableLabel(label)) return false;
  const safeAutocomplete = isAutofillSuppressedNonPassword(el, label) ? '' : (el.getAttribute('autocomplete') || '');
  const combined = `${label} ${el.id} ${el.getAttribute('name') || ''} ${el.getAttribute('aria-label') || ''} ${safeAutocomplete}`;
  if (isSensitiveElement(el, label) || isSensitiveText(combined) || SENSITIVE_LEARN_REGEX.test(combined)) return false;
  if ((fieldType === 'checkbox' || fieldType === 'radio') && DECLARATION_LEARN_REGEX.test(combined)) return false;
  if (SEARCH_META_REGEX.test(`${el.id} ${el.getAttribute('name') || ''} ${el.getAttribute('placeholder') || ''}`)) return false;
  if (wasAutofilledWithSameValue(el, rawValue, displayValue)) return false;
  return true;
}

function normalizePreferenceValue(prop: string, val: string): string {
  const lower = val.trim().toLowerCase();
  if (prop === 'willingToRelocate') {
    if (lower === 'yes' || lower.startsWith('yes ')) return 'yes';
    if (lower === 'no' || lower.startsWith('no ')) return 'no';
    if (lower.includes('negotiable') || lower.includes('discussion')) return 'negotiable';
  }
  if (prop === 'willingToTravel') {
    if (lower === 'yes' || lower.startsWith('yes ') || lower.includes('frequent')) return 'yes';
    if (lower === 'no' || lower.startsWith('no ')) return 'no';
    if (lower.includes('moderate') || lower.includes('occasional')) return 'moderate';
  }
  if (prop === 'workplaceType') {
    if (lower.includes('remote') && !lower.includes('hybrid')) return 'remote';
    if (lower.includes('hybrid')) return 'hybrid';
    if (lower.includes('office') || lower.includes('on-site') || lower.includes('onsite')) return 'office';
  }
  return val.trim();
}

export function learnFromElement(
  el: HTMLElement,
  profile: CandidateProfile,
  options: { explicitInteraction?: boolean } = {}
): LearnedProfileUpdates | null {
  const extracted = extractUserAnswerFromElement(el, options);
  if (!extracted) return null;

  const label = resolveFieldLabel(el);
  if (!isLearnableField(el, label, extracted.rawValue, extracted.value, extracted.fieldType)) {
    return null;
  }

  const detectedField: DetectedField = {
    id: el.id || '',
    name: el.getAttribute('name') || '',
    selector: '',
    type: extracted.fieldType,
    label,
    placeholder: el.getAttribute('placeholder') || el.getAttribute('aria-placeholder') || '',
    autocomplete: el.getAttribute('autocomplete') || '',
    ariaLabel: el.getAttribute('aria-label') || '',
    required: el.hasAttribute('required') || el.getAttribute('aria-required') === 'true',
    currentValue: extracted.value,
    hasValue: true,
  };

  const [mapping] = matchFieldsToProfile([detectedField], profile);
  const updates: LearnedProfileUpdates = {};
  const mappedProp = mapping?.mappedProperty || 'NONE';
  const existingMappedVal = mapping?.mappedValue != null ? String(mapping.mappedValue).trim() : '';

  if (existingMappedVal && existingMappedVal.toLowerCase() === extracted.value.trim().toLowerCase()) {
    return null;
  }

  if (mappedProp.startsWith('personalInfo.')) {
    const key = mappedProp.slice('personalInfo.'.length);
    if (WRITABLE_PERSONAL_KEYS.has(key) && !THIRD_PARTY_REGEX.test(label)) {
      const currentPersonal = String((profile.personalInfo as any)[key] || '').trim();
      if (!currentPersonal) {
        updates.personalInfoUpdates = { [key]: extracted.value.trim() } as Partial<CandidateProfile['personalInfo']>;
        return updates;
      }
    }
    // If personalInfo field is already set with a different value or third-party label,
    // save exact question label in customAnswers only if it is clearly a distinct question
    if (THIRD_PARTY_REGEX.test(label) || /\balt(?:ernate)?\b|\bsecondary\b|\bother\b/i.test(label)) {
      updates.customAnswers = { [label]: extracted.value.trim() };
      return updates;
    }
    return null;
  }

  if (mappedProp.startsWith('preferences.')) {
    const key = mappedProp.slice('preferences.'.length);
    const normalizedVal = normalizePreferenceValue(key, extracted.value);
    const currentPref = String((profile.preferences as any)[key] || '').trim();

    if (WIZARD_PREFERENCE_KEYS.has(key)) {
      if (currentPref.toLowerCase() !== normalizedVal.toLowerCase()) {
        updates.preferenceUpdates = { [key]: normalizedVal };
        return updates;
      }
      return null;
    }

    // Extended preference rules (e.g. workAuthorization, requireSponsorship, veteranStatus):
    // update both preferences[key] and customAnswers[label] so user can inspect/manage them in UI
    updates.preferenceUpdates = { [key]: extracted.value.trim() };
    updates.customAnswers = { [label]: extracted.value.trim() };
    return updates;
  }

  if (mappedProp.startsWith('commonQuestions.')) {
    if (mappedProp.startsWith('commonQuestions.customAnswers.')) {
      updates.customAnswers = { [label]: extracted.value.trim() };
      return updates;
    }
    const key = mappedProp.slice('commonQuestions.'.length);
    const currentAnswer = String((profile.commonQuestions as any)[key] || '').trim();
    if (!currentAnswer) {
      updates.commonQuestionUpdates = { [key]: extracted.value.trim() };
      return updates;
    }
    updates.customAnswers = { [label]: extracted.value.trim() };
    return updates;
  }

  // Unrecognized / custom question or non-matching structured field: learn for future forms
  updates.customAnswers = { [label]: extracted.value.trim() };
  return updates;
}

function mergeLearnedUpdates(target: LearnedProfileUpdates, source: LearnedProfileUpdates): void {
  if (source.personalInfoUpdates) {
    target.personalInfoUpdates = { ...(target.personalInfoUpdates || {}), ...source.personalInfoUpdates };
  }
  if (source.preferenceUpdates) {
    target.preferenceUpdates = { ...(target.preferenceUpdates || {}), ...source.preferenceUpdates };
  }
  if (source.commonQuestionUpdates) {
    target.commonQuestionUpdates = { ...(target.commonQuestionUpdates || {}), ...source.commonQuestionUpdates };
  }
  if (source.customAnswers) {
    target.customAnswers = { ...(target.customAnswers || {}), ...source.customAnswers };
  }
}

export function hasLearnedUpdates(updates: LearnedProfileUpdates): boolean {
  return Boolean(
    (updates.personalInfoUpdates && Object.keys(updates.personalInfoUpdates).length > 0) ||
    (updates.preferenceUpdates && Object.keys(updates.preferenceUpdates).length > 0) ||
    (updates.commonQuestionUpdates && Object.keys(updates.commonQuestionUpdates).length > 0) ||
    (updates.customAnswers && Object.keys(updates.customAnswers).length > 0)
  );
}

/**
 * Scans all visible form fields on the document and extracts every question & response
 * filled by the user themselves (skipping fields left at AutoFillBot's written value).
 */
export function learnFromDocument(
  root: Document | HTMLElement = document,
  profile: CandidateProfile
): LearnedProfileUpdates {
  const aggregated: LearnedProfileUpdates = {};
  const detected = detectFormFields(root);
  const visitedRadioGroups = new Set<string>();

  for (const field of detected) {
    if (field.isSensitive) continue;
    const el = resolveField(root, field.selector);
    if (!el) continue;

    if (field.type === 'radio' && field.name) {
      if (visitedRadioGroups.has(field.name)) continue;
      visitedRadioGroups.add(field.name);
    }

    const learned = learnFromElement(el, profile, { explicitInteraction: false });
    if (learned) {
      mergeLearnedUpdates(aggregated, learned);
    }
  }

  return aggregated;
}
