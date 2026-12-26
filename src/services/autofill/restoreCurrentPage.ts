import type { SavedFieldAnswer } from '../../types';
import { detectFormFields } from './fieldDetector';
import { fillFormFields } from './fieldFiller';
import { capturePage } from './pageSession';
import { resolveField, nativeRadioGroup, isSensitiveText } from './domSafety';

export async function restoreCurrentPage(answers: Record<string, SavedFieldAnswer>, root: Document | HTMLElement = document, isCurrent?: () => boolean): Promise<number> {
  const doc = root.ownerDocument || root as Document;
  const page = capturePage(doc);
  const fields = detectFormFields(root);
  const mappings = fields.flatMap(field => {
    const saved = Object.values(answers).find(answer => {
      let selectorMatches = answer.selector === field.selector;
      // Legacy drafts stored a radio group selector rather than the selected radio's selector.
      if (!selectorMatches && field.type === 'radio' && answer.fieldType === 'radio' && answer.fieldName === field.name) {
        const el = resolveField(root, field.selector);
        try {
          const matches = Array.from(root.querySelectorAll(answer.selector));
          selectorMatches = !!el && el.matches('input[type="radio"]') && matches.includes(el) &&
            matches.every(node => nativeRadioGroup(el as HTMLInputElement).includes(node as HTMLInputElement));
        } catch { /* Invalid legacy selector. */ }
      }
      return selectorMatches &&
      (!answer.pageKey || answer.pageKey === page.key) &&
      (!answer.pageKey || answer.label === field.label) &&
      answer.fieldType === field.type && (!answer.fieldName || answer.fieldName === field.name);
    });
    if (!saved || field.isSensitive || field.hasValue) return [];
    if (isSensitiveText(`${saved.label || ''} ${saved.fieldName || ''} ${saved.fieldId || ''}`)) return [];
    return [{ expectedLabel: field.label, fieldId: field.id, selector: field.selector, fieldName: field.name, fieldLabel: field.label,
      fieldType: field.type, mappedProperty: 'savedAnswer', mappedValue: saved.value,
      confidence: 'HIGH' as const, reason: 'Explicit draft restoration', status: 'pending' as const }];
  });
  const summary = await fillFormFields(mappings, root, { isCurrent: () => page.isCurrent() && (!isCurrent || isCurrent()) });
  return summary.filled;
}
