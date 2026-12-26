import type { CandidateProfile, DetectedField, FieldMapping, AutofillSummary } from '../../types';
import { detectFormFields, queryDeep, resolveFieldLabel } from './fieldDetector';
import { fillFormFields, observeUserEdits } from './fieldFiller';
import { isVisible, resolveField } from './domSafety';
import { matchFieldsToProfile } from './fieldMatcher';
import { applicationUrl } from '../urlIdentity';

const STEP_SELECTOR = '[aria-current="step"], [role="tab"][aria-selected="true"], [data-automation-id="progressBarActiveStep"]';

export function currentStep(doc: Document = document): string {
  const marker = queryDeep(doc, STEP_SELECTOR).filter(isVisible)
    .map(el => `${el.id}:${el.getAttribute('aria-label') || el.textContent?.trim() || ''}`).join('|');
  if (marker) return marker;
  return queryDeep(doc, 'h1, h2, [data-automation-id="pageHeader"]').filter(isVisible)
    .map(el => el.textContent?.trim() || '').join('|');
}

export function pageKey(doc: Document = document): string { return `${applicationUrl(doc.location.href, true)}::${currentStep(doc)}`; }

/** Identity of the current page, never a command to move to that page. */
export function capturePage(doc: Document = document) {
  const url = doc.location.href;
  const step = currentStep(doc);
  const fields = detectFormFields(doc);
  const anchors = fields.map(f => ({ el: resolveField(doc, f.selector), name: f.name, label: f.label }));
  const modal = queryDeep(doc, '[role="dialog"][aria-modal="true"], dialog[open]').filter(isVisible).at(-1);
  return {
    key: `${applicationUrl(url, true)}::${step}`,
    step,
    isCurrent: () => {
      if (doc.location.href !== url || currentStep(doc) !== step) return false;
      const liveModal = queryDeep(doc, '[role="dialog"][aria-modal="true"], dialog[open]').filter(isVisible).at(-1);
      if (liveModal !== modal) return false;
      // A complete unmount/hide means the user moved on, including same-URL wizards.
      return anchors.length === 0 || anchors.some(({ el, name, label }) => el && isVisible(el) && (el.getAttribute('name') || '') === name && resolveFieldLabel(el) === label);
    },
  };
}

/** One bounded, cancellable transaction per click; observers never fill a future page. */
export class PageAutofillSession {
  private active: Promise<AutofillSummary> | null = null;
  private generation = 0;
  cancel() { this.generation++; }

  run(loadProfile: () => Promise<CandidateProfile>, doc: Document = document): Promise<AutofillSummary> {
    if (this.active) return this.active;
    const page = capturePage(doc);
    const generation = ++this.generation;
    const promise = this.fill(loadProfile, doc, () => generation === this.generation && page.isCurrent());
    this.active = promise;
    void promise.finally(() => { if (this.active === promise) this.active = null; }).catch(() => {});
    return promise;
  }

  private async fill(loadProfile: () => Promise<CandidateProfile>, doc: Document, isCurrent: () => boolean): Promise<AutofillSummary> {
    observeUserEdits(doc);
    const navigation = (event: Event) => {
      if (!event.isTrusted) return;
      const target = event.composedPath()[0] as HTMLElement;
      const button = target?.closest?.('button, [role="button"], a, input[type="submit"]');
      if (button && /\b(next|back|previous|continue|submit|finish|save.*continue)\b/i.test(button.textContent || button.getAttribute('aria-label') || (button as HTMLInputElement).value || '')) this.cancel();
    };
    doc.addEventListener('click', navigation, true);
    const onExit = () => this.cancel();
    doc.defaultView?.addEventListener('pagehide', onExit);
    const observer = new MutationObserver(() => { dirty = true; });
    let dirty = true;
    const observed = new WeakSet<Node>();
    const observe = () => {
      const roots: Node[] = [doc.documentElement, ...queryDeep(doc, '*').flatMap(el => el.shadowRoot ? [el.shadowRoot] : [])];
      for (const root of roots) if (!observed.has(root)) {
        observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'style', 'class', 'disabled', 'aria-hidden', 'aria-current', 'aria-selected'] });
        observed.add(root);
      }
    };
    // Cache only this profile snapshot's semantic matches. No PII in the page's storage.
    const cache = new Map<string, FieldMapping>();
    const results = new Map<string, FieldMapping>();
    try {
      const profile = await loadProfile();
      const deadline = Date.now() + 1800;
      while (isCurrent() && Date.now() <= deadline) {
        if (dirty) {
          dirty = false;
          observe();
          const fields = detectFormFields(doc);
          const mappings = fields.map((field: DetectedField) => {
            const key = JSON.stringify([field.selector, field.type, field.label, field.name, field.autocomplete, field.options]);
            let mapping = cache.get(key);
            if (!mapping) {
              mapping = matchFieldsToProfile([field], profile)[0];
              cache.set(key, mapping);
            }
            return { ...mapping, status: field.hasValue ? 'skipped' as const : mapping.status };
          });
          const summary = await fillFormFields(mappings, doc, { isCurrent });
          for (const mapping of summary.details) {
            if (results.get(mapping.selector)?.status !== 'applied') results.set(mapping.selector, mapping);
          }
        }
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      const details = [...results.values()];
      return { totalDetected: details.length, filled: details.filter(m => m.status === 'applied').length,
        skipped: details.filter(m => m.status === 'skipped').length,
        unresolved: details.filter(m => m.status === 'unresolved').length, details };
    } finally {
      observer.disconnect();
      doc.removeEventListener('click', navigation, true);
      doc.defaultView?.removeEventListener('pagehide', onExit);
    }
  }
}
