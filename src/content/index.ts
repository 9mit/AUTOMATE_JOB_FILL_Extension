import { isEditable, isPasswordElement, isSensitiveElement, markAsPasswordElement } from '../services/autofill/domSafety';
/**
 * AutoFillBot In-Page Content Script (Manifest V3)
 * Shadow DOM Encapsulated & Security Hardened
 */

import { AdapterFactory } from '../services/adapters/AdapterFactory';
import { draftManager } from '../services/draft/draftManager';
import { sessionExpiryDetector } from '../services/draft/sessionExpiryDetector';
import { matchFieldsToProfile } from '../services/autofill/fieldMatcher';
import { PageAutofillSession, capturePage, currentStep, pageKey } from '../services/autofill/pageSession';
import { restoreCurrentPage } from '../services/autofill/restoreCurrentPage';
import { fillFormFields, observeUserEdits, isElementAutofillDispatching } from '../services/autofill/fieldFiller';
import { generateUniqueSelector, resolveFieldLabel } from '../services/autofill/fieldDetector';
import {
  getAutofillProfile,
  getSubmissionStats,
  getUniqueAppliesCount,
  isExcludedDomain,
  isJobRelatedUrl,
  isSiteEnabledForUrl,
  saveLearnedAnswersToExtensionStorage,
} from '../services/db';
import { hasLearnedUpdates, learnFromDocument, learnFromElement } from '../services/autofill/selfLearning';
import type { FieldMapping, SessionExpirationEvent, SavedFieldAnswer } from '../types';

/**
 * Robust HTML sanitizer to neutralize DOM XSS from untrusted web inputs or values
 */
function escapeHtml(unsafe: any): string {
  if (unsafe === null || unsafe === undefined) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatFieldLabel(label?: string, fieldName?: string, fallback?: string): string {
  if (label && label.trim() && !label.includes('>') && !label.includes('[') && !label.includes('#') && label !== 'Field' && label !== 'Select Field') {
    return label.trim();
  }
  if (fieldName && fieldName.trim()) {
    const parts = fieldName.split(/[$_]/);
    const last = parts[parts.length - 1];
    if (last && last.length > 2) {
      const clean = last.replace(/^(?:txt|ddl|chk|rdo|btn|lbl)/i, '');
      if (clean) {
        return clean.replace(/([A-Z])/g, ' $1').trim();
      }
    }
    return fieldName.replace(/([A-Z])/g, ' $1').trim();
  }
  if (fallback && !fallback.includes('>') && !fallback.includes('[') && !fallback.includes(':') && !fallback.includes('#')) {
    return fallback;
  }
  return 'Form Question';
}

function getDisplayPortalName(name?: string): string {
  if (!name) return 'Job Form';
  if (name.includes('Google Forms')) return 'Google Forms';
  if (name.includes('Microsoft Forms')) return 'Microsoft Forms';
  if (name.includes('Jio Careers')) return 'Jio Careers';
  if (name.includes('Generic') || name.includes('Portal')) return 'Job Form';
  return name.replace(/\s*Adapter\s*$/i, '');
}

const INJECTED_STYLES = `
  *, *::before, *::after {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  }

  #autofillbot-widget-root {
    position: fixed;
    bottom: 24px;
    right: 24px;
    z-index: 2147483647;
    font-size: 13px;
    line-height: 1.5;
    color: #0f172a;
    pointer-events: auto;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  .autofillbot-badge-btn {
    display: flex;
    align-items: center;
    gap: 8px;
    background: #0f172a;
    color: #ffffff;
    padding: 8px 14px;
    border-radius: 9999px;
    border: 1px solid #334155;
    cursor: pointer;
    box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.4), 0 4px 6px -4px rgba(15, 23, 42, 0.2);
    font-weight: 600;
    font-size: 12px;
    letter-spacing: -0.01em;
    transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
    user-select: none;
  }

  .autofillbot-badge-btn:hover {
    background: #1e293b;
    border-color: #475569;
    transform: translateY(-1px);
    box-shadow: 0 14px 28px -5px rgba(15, 23, 42, 0.45), 0 6px 10px -4px rgba(15, 23, 42, 0.25);
  }

  .autofillbot-badge-btn:active {
    transform: translateY(0);
  }

  .autofillbot-pulse-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background-color: #10b981;
    box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.25);
    flex-shrink: 0;
  }

  .autofillbot-panel {
    position: absolute;
    bottom: 48px;
    right: 0;
    width: 340px;
    background: #ffffff;
    border-radius: 14px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.15), 0 8px 10px -6px rgba(15, 23, 42, 0.05);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    animation: autofillbot-fade-in 0.15s ease-out;
  }

  @keyframes autofillbot-fade-in {
    from { opacity: 0; transform: translateY(6px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .autofillbot-panel-header {
    padding: 12px 14px;
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .autofillbot-panel-body {
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .autofillbot-btn-primary {
    background: #0f172a;
    color: #ffffff;
    border: 1px solid transparent;
    border-radius: 8px;
    padding: 8px 14px;
    font-weight: 600;
    font-size: 12px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    transition: background 0.15s ease, opacity 0.15s ease;
  }

  .autofillbot-btn-primary:hover {
    background: #1e293b;
  }

  .autofillbot-btn-primary:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .autofillbot-btn-secondary {
    background: #ffffff;
    color: #334155;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 7px 12px;
    font-weight: 500;
    font-size: 12px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  }

  .autofillbot-btn-secondary:hover {
    background: #f8fafc;
    border-color: #cbd5e1;
    color: #0f172a;
  }

  .autofillbot-modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(15, 23, 42, 0.6);
    backdrop-filter: blur(4px);
    z-index: 2147483647;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    pointer-events: auto;
  }

  .autofillbot-modal {
    background: #ffffff;
    border-radius: 14px;
    max-width: 620px;
    width: 100%;
    max-height: 85vh;
    box-shadow: 0 25px 50px -12px rgba(15, 23, 42, 0.25);
    border: 1px solid #e2e8f0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    animation: autofillbot-fade-in 0.18s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .autofillbot-modal-header {
    padding: 14px 18px;
    border-bottom: 1px solid #e2e8f0;
    background: #f8fafc;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .autofillbot-modal-body {
    padding: 16px 18px;
    overflow-y: auto;
    max-height: 55vh;
  }

  .autofillbot-modal-footer {
    padding: 12px 18px;
    border-top: 1px solid #e2e8f0;
    background: #f8fafc;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
  }

  .autofillbot-toast {
    position: fixed;
    top: 24px;
    right: 24px;
    z-index: 2147483647;
    color: white;
    padding: 10px 16px;
    border-radius: 8px;
    border: 1px solid #334155;
    font-size: 12px;
    font-weight: 500;
    box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.4);
    display: flex;
    align-items: center;
    gap: 8px;
    transition: opacity 0.2s ease;
    pointer-events: auto;
  }

  /* Custom scrollbar within Shadow DOM */
  ::-webkit-scrollbar {
    width: 5px;
    height: 5px;
  }
  ::-webkit-scrollbar-track {
    background: transparent;
  }
  ::-webkit-scrollbar-thumb {
    background: #cbd5e1;
    border-radius: 9999px;
  }
  ::-webkit-scrollbar-thumb:hover {
    background: #94a3b8;
  }
`;

class AutoFillBotContentScript {
  ready: Promise<void> = Promise.resolve();
  private adapter = AdapterFactory.getAdapter(window.location.href);
  private shadowRoot: ShadowRoot | null = null;
  private widgetRoot: HTMLElement | null = null;
  private isPanelOpen = false;
  private currentMappings: FieldMapping[] = [];
  private postSubmitObserver: MutationObserver | null = null;
  private isEnabledOnSite = false;
  private messageListenerAttached = false;
  private autosaveAttached = false;
  private fillSession = new PageAutofillSession();
  private learnTimers = new WeakMap<HTMLElement, number>();
  private totalAppliesCount = 0;
  private learnedAnswersCount = 0;

  async init() {
    const isTop = window === window.top;
    const isSupportedFormFrame = window.location.href.includes('docs.google.com/forms') || window.location.href.includes('forms.office.com');

    // Do not run inside arbitrary third-party iframes (reCAPTCHA, ogs.google.com, trackers)
    if (!isTop && !isSupportedFormFrame && !isJobRelatedUrl(window.location.href, window.location.hostname)) {
      return;
    }

    // Do not run on excluded non-job domains (e.g. YouTube, Reddit, Google search/auth, Mistral)
    if (isExcludedDomain(window.location.href)) {
      return;
    }

    // Always attach message listener so popup can query status or toggle enablement
    this.setupMessageListener();

    // Check whether AutoFillBot is enabled for this website
    const isEnabled = await isSiteEnabledForUrl(window.location.href, window.location.hostname);
    if (!isEnabled) {
      console.log(`AutoFillBot: Inactive on ${window.location.hostname} (site disabled)`);
      return;
    }

    await this.activateOnSite();
  }

  /**
   * Verified job form check: ensures page has authentic job application fields,
   * not just search boxes, chat prompts, or comment forms.
   */
  private hasRealActiveJobInputs(doc: Document = document): boolean {
    const inputs = Array.from(
      doc.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
        'input:not([type="hidden"]):not([type="password"]):not([type="search"]), select, textarea, [role="radio"], [role="checkbox"]'
      )
    );

    const legitimateJobInputs = inputs.filter(el => {
      const label = resolveFieldLabel(el);
      if (isPasswordElement(el, label) || isSensitiveElement(el, label)) return false;
      const meta = `${el.id} ${el.name} ${el.className} ${el.getAttribute('placeholder') || ''} ${el.getAttribute('aria-label') || ''}`.toLowerCase();
      if (
        meta.includes('search') ||
        meta.includes('query') ||
        meta.includes('filter') ||
        meta.includes('chat') ||
        meta.includes('prompt') ||
        el.getAttribute('role') === 'searchbox'
      ) {
        return false;
      }
      return true;
    });

    return legitimateJobInputs.length >= 2;
  }

  async activateOnSite() {
    if (this.isEnabledOnSite) return;
    this.isEnabledOnSite = true;
    observeUserEdits(document);
    console.log(`AutoFillBot: Active on ${this.adapter.name}`);

    const url = window.location.href;
    const isJobPortal =
      isJobRelatedUrl(url, window.location.hostname) ||
      this.adapter.name !== 'Generic Portal Adapter';

    const hasActiveInputs = this.hasRealActiveJobInputs(document);
    const existingDraft = await draftManager.init(url, document);
    const hasSavedAnswers = existingDraft && Object.keys(existingDraft.formAnswers || {}).length > 0;

    // Attach session expiry detection ONLY where draft answers actually exist to protect
    if ((isJobPortal || this.isEnabledOnSite) && (hasActiveInputs || hasSavedAnswers) && hasSavedAnswers) {
      sessionExpiryDetector.onExpired((event) => {
        this.renderSessionExpiredModal(event);
      });
      sessionExpiryDetector.start(document);

      if (this.adapter.isSessionExpired(document)) {
        return;
      }
    }

    // Attach listeners if on recognized job portal or user enabled with active inputs or saved drafts
    if (this.isEnabledOnSite) {
      if (!this.autosaveAttached) {
        this.attachAutosaveListeners();
        this.attachSubmissionListeners();
        this.setupPostSubmissionObserver();
        this.autosaveAttached = true;
      }
      this.syncStatsCounts();
    }
  }

  private async syncStatsCounts() {
    try {
      const [applies, profile] = await Promise.all([
        getUniqueAppliesCount().catch(() => 0),
        getAutofillProfile().catch(() => null),
      ]);
      this.totalAppliesCount = applies;
      this.learnedAnswersCount = Object.keys(profile?.commonQuestions?.customAnswers || {}).length;
      this.updateWidgetState();
    } catch {}
  }

  private scheduleLearnFromElement(el: HTMLElement, immediate = false, explicitInteraction = false) {
    const existingTimer = this.learnTimers.get(el);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.learnTimers.delete(el);
    }

    if (immediate) {
      void this.learnSingleElement(el, explicitInteraction);
    } else {
      const timer = window.setTimeout(() => {
        this.learnTimers.delete(el);
        void this.learnSingleElement(el, explicitInteraction);
      }, 750);
      this.learnTimers.set(el, timer);
    }
  }

  private async learnSingleElement(el: HTMLElement, explicitInteraction = false) {
    if (!this.isEnabledOnSite) return;
    try {
      const profile = await getAutofillProfile().catch(() => null);
      if (!profile) return;
      const updates = learnFromElement(el, profile, { explicitInteraction });
      if (updates && hasLearnedUpdates(updates)) {
        const res = await saveLearnedAnswersToExtensionStorage(updates);
        if (res.learnedCount > 0) {
          this.learnedAnswersCount = Object.keys(res.profile.commonQuestions?.customAnswers || {}).length;
          this.updateWidgetState();
        }
      }
    } catch {}
  }

  private async learnFromCurrentForm(): Promise<number> {
    if (!this.isEnabledOnSite) return 0;
    try {
      const profile = await getAutofillProfile().catch(() => null);
      if (!profile) return 0;
      const updates = learnFromDocument(document, profile);
      if (hasLearnedUpdates(updates)) {
        const res = await saveLearnedAnswersToExtensionStorage(updates);
        if (res.learnedCount > 0) {
          this.learnedAnswersCount = Object.keys(res.profile.commonQuestions?.customAnswers || {}).length;
          this.updateWidgetState();
          return res.learnedCount;
        }
      }
    } catch {}
    return 0;
  }

  deactivateOnSite() {
    this.isEnabledOnSite = false;
    this.fillSession.cancel();
    sessionExpiryDetector.stop();
    draftManager.destroy();
    if (this.postSubmitObserver) {
      this.postSubmitObserver.disconnect();
      this.postSubmitObserver = null;
    }
    this.hideWidget();
    const expiredModal = this.shadowRoot?.querySelector('#autofillbot-expired-modal');
    expiredModal?.remove();
    const mappingModal = this.shadowRoot?.querySelector('#autofillbot-mapping-modal');
    mappingModal?.remove();
    const restoreModal = this.shadowRoot?.querySelector('#autofillbot-restore-modal');
    restoreModal?.remove();
    const toast = this.shadowRoot?.querySelector('#autofillbot-toast');
    toast?.remove();
    console.log(`AutoFillBot: Deactivated on ${window.location.hostname}`);
  }

  private setupMessageListener() {
    if (this.messageListenerAttached) return;
    this.messageListenerAttached = true;

    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (message.type === 'AUTOFILLBOT_SET_SITE_ENABLED') {
          if (message.enabled) {
            this.activateOnSite();
          } else {
            this.deactivateOnSite();
          }
          sendResponse({ success: true, enabled: message.enabled });
          return false;
        } else if (message.type === 'AUTOFILLBOT_TRIGGER_FAST_AUTOFILL' || message.type === 'APPLYMATE_TRIGGER_FAST_AUTOFILL') {
          this.executeFastAutofill().then(sendResponse);
          return true;
        } else if (message.type === 'AUTOFILLBOT_TRIGGER_AUTOFILL' || message.type === 'APPLYMATE_TRIGGER_AUTOFILL') {
          this.openAutofillPreview();
          sendResponse({ success: true });
          return false;
        } else if (message.type === 'AUTOFILLBOT_TRIGGER_RESTORE' || message.type === 'APPLYMATE_TRIGGER_RESTORE') {
          this.handleRestore();
          sendResponse({ success: true });
          return false;
        } else if (message.type === 'AUTOFILLBOT_TOGGLE_WIDGET' || message.type === 'AUTOFILLBOT_SHOW_WIDGET') {
          this.toggleWidget();
          sendResponse({ success: true });
          return false;
        } else if (message.type === 'AUTOFILLBOT_HIDE_WIDGET') {
          this.hideWidget();
          sendResponse({ success: true });
          return false;
        } else if (message.type === 'AUTOFILLBOT_GET_STATUS' || message.type === 'APPLYMATE_GET_STATUS') {
          const draft = draftManager.getCurrentDraft();
          const detected = this.adapter.detectFields(document);
          Promise.all([
            getSubmissionStats(),
            getUniqueAppliesCount().catch(() => 0),
            getAutofillProfile().catch(() => null),
          ])
            .then(([stats, totalApplies, profile]) => {
              const applies = Math.max(stats.totalSubmissions, totalApplies);
              const learnedCount = Object.keys(profile?.commonQuestions?.customAnswers || {}).length;
              this.totalAppliesCount = applies;
              this.learnedAnswersCount = learnedCount;
              sendResponse({
                active: this.isEnabledOnSite,
                portal: this.adapter.name,
                draftSaved: draft ? Object.keys(draft.formAnswers).length : 0,
                fieldsDetected: detected.length,
                currentStep: currentStep(document),
                totalSubmissions: applies,
                totalApplies: applies,
                learnedCount,
              });
            })
            .catch(() => {
              sendResponse({
                active: this.isEnabledOnSite,
                portal: this.adapter.name,
                draftSaved: draft ? Object.keys(draft.formAnswers).length : 0,
                fieldsDetected: detected.length,
                totalSubmissions: 0,
                totalApplies: 0,
                learnedCount: 0,
              });
            });
          return true;
        }
        return false;
      });
    }
  }

  /**
   * Lazily create and mount the Shadow DOM root host
   */
  private ensureShadowRoot(): ShadowRoot {
    if (!this.shadowRoot) {
      let host = document.getElementById('autofillbot-root-host');
      if (!host) {
        host = document.createElement('div');
        host.id = 'autofillbot-root-host';
        host.style.cssText = 'all: initial; position: relative; z-index: 2147483647;';
        (document.body || document.documentElement).appendChild(host);
      }
      // An extension update invalidates the old isolated world but leaves its UI host behind.
      this.shadowRoot = host.shadowRoot || host.attachShadow({ mode: 'open' });
      this.shadowRoot.replaceChildren();

      const styleEl = document.createElement('style');
      styleEl.textContent = INJECTED_STYLES;
      this.shadowRoot.appendChild(styleEl);
    }
    return this.shadowRoot;
  }

  /**
   * Monitor DOM inputs for continuous autosaving
   */
  private attachAutosaveListeners() {
    // Remember inputs that start out as password fields even if a "Show password"
    // toggle later changes their type attribute to "text".
    document.addEventListener(
      'focusin',
      (e) => {
        const target = e.composedPath()[0] as HTMLElement;
        if (target && target.tagName) {
          markAsPasswordElement(target);
        }
      },
      true
    );

    document.addEventListener(
      'input',
      (e) => {
        if (!this.isEnabledOnSite) return;
        const target = e.composedPath()[0] as HTMLElement;
        if (!target || !target.tagName || !target.isConnected) return;
        const tagName = target.tagName.toLowerCase();
        if (tagName !== 'input' && tagName !== 'textarea') return;
        markAsPasswordElement(target);
        const targetLabel = resolveFieldLabel(target);
        if (!isEditable(target, targetLabel)) return;
        if (isSensitiveElement(target, targetLabel)) return;

        if (tagName === 'input' || tagName === 'textarea') {
          const input = target as HTMLInputElement | HTMLTextAreaElement;
          const type = (input.getAttribute('type') || 'text').toLowerCase();
          if (['password', 'hidden', 'search', 'file', 'radio', 'checkbox'].includes(type)) return;
          if (input.getAttribute('role') === 'searchbox') return;
          const inputMeta = `${input.name} ${input.id} ${input.className} ${input.getAttribute('aria-label') || ''}`.toLowerCase();
          if (inputMeta.includes('search') || inputMeta.includes('query')) return;

          draftManager.saveAnswer(
            {
              pageKey: pageKey(document),
              selector: this.getSelector(input),
              fieldId: input.id,
              fieldName: input.name,
              label: resolveFieldLabel(input),
              fieldType: tagName === 'textarea' ? 'textarea' : (type as any),
              value: input.value,
              timestamp: Date.now(),
            },
            false // debounced
          );
          if (!isElementAutofillDispatching(input)) {
            this.scheduleLearnFromElement(input, false, false);
          }
          this.updateWidgetState();
        }
      },
      true
    );

    document.addEventListener(
      'focusout',
      (e) => {
        if (!this.isEnabledOnSite) return;
        const target = e.composedPath()[0] as HTMLElement;
        if (!target || !target.tagName || !target.isConnected) return;
        const tagName = target.tagName.toLowerCase();
        if (tagName !== 'input' && tagName !== 'textarea' && !target.matches?.('[contenteditable="true"], [role="textbox"]')) return;
        markAsPasswordElement(target);
        const targetLabel = resolveFieldLabel(target);
        if (!isEditable(target, targetLabel)) return;
        if (isSensitiveElement(target, targetLabel)) return;
        if (isElementAutofillDispatching(target)) return;
        if (tagName === 'input' || tagName === 'textarea' || target.matches('[contenteditable="true"], [role="textbox"]')) {
          this.scheduleLearnFromElement(target, true, false);
        }
      },
      true
    );

    document.addEventListener(
      'change',
      (e) => {
        if (!this.isEnabledOnSite) return;
        const target = e.composedPath()[0] as HTMLElement;
        if (!target || !target.tagName || !target.isConnected) return;
        const tagName = target.tagName.toLowerCase();
        if (tagName !== 'select' && tagName !== 'input') return;
        markAsPasswordElement(target);
        const targetLabel = resolveFieldLabel(target);
        if (!isEditable(target, targetLabel)) return;
        if (isSensitiveElement(target, targetLabel)) return;

        if (tagName === 'select') {
          const select = target as HTMLSelectElement;
          draftManager.saveAnswer(
            {
              pageKey: pageKey(document),
              selector: this.getSelector(select),
              fieldId: select.id,
              fieldName: select.name,
              label: resolveFieldLabel(select),
              fieldType: 'select',
              value: select.value,
              timestamp: Date.now(),
            },
            true // immediate
          );
          if (!isElementAutofillDispatching(select)) {
            this.scheduleLearnFromElement(select, true, true);
          }
          this.updateWidgetState();
        } else if (tagName === 'input') {
          const input = target as HTMLInputElement;
          const type = (input.getAttribute('type') || '').toLowerCase();
          if (type === 'radio' || type === 'checkbox') {
            const answerValue = type === 'radio' ? input.value : input.checked;
            const selectorKey = this.getSelector(input);
            draftManager.saveAnswer(
              {
                pageKey: pageKey(document),
                selector: selectorKey,
                fieldId: input.id,
                fieldName: input.name,
                label: resolveFieldLabel(input),
                fieldType: type as any,
                value: answerValue,
                timestamp: Date.now(),
              },
              true // immediate
            );
            if (!isElementAutofillDispatching(input)) {
              this.scheduleLearnFromElement(input, true, true);
            }
            this.updateWidgetState();
          } else {
            if (!isElementAutofillDispatching(input)) {
              this.scheduleLearnFromElement(input, true, false);
            }
          }
        }
      },
      true
    );

    // Support autosave for custom ARIA radio and checkbox controls (e.g. Google Forms, Microsoft Forms)
    document.addEventListener(
      'click',
      (e) => {
        if (!this.isEnabledOnSite) return;
        const target = e.composedPath()[0] as HTMLElement;
        if (!target || !target.tagName || !target.isConnected) return;
        const roleEl = target.closest?.<HTMLElement>('[role="radio"], [role="checkbox"]');
        if (!roleEl) return;
        markAsPasswordElement(roleEl);
        const targetLabel = resolveFieldLabel(roleEl);
        if (!isEditable(roleEl, targetLabel)) return;
        if (isSensitiveElement(roleEl, targetLabel)) return;
        if (roleEl) {
          const role = roleEl.getAttribute('role') || 'radio';
          const label = resolveFieldLabel(roleEl);
          const val = (roleEl.getAttribute('data-value') || roleEl.getAttribute('aria-label') || roleEl.textContent || '').trim();
          setTimeout(() => {
            const isChecked = role === 'radio' ? val : roleEl.getAttribute('aria-checked') === 'true';
            draftManager.saveAnswer(
              {
                pageKey: pageKey(document),
              selector: this.getSelector(roleEl),
                fieldId: roleEl.id,
                label,
                fieldType: role as any,
                value: isChecked,
                timestamp: Date.now(),
              },
              true
            );
            if (!isElementAutofillDispatching(roleEl)) {
              this.scheduleLearnFromElement(roleEl, true, true);
            }
            this.updateWidgetState();
          }, 50);
        }
      },
      true
    );
  }

  private attachSubmissionListeners() {
    // 1. Native form submit event
    document.addEventListener(
      'submit',
      () => {
        if (!this.isEnabledOnSite) return;
        this.handleSubmissionEvent();
      },
      true
    );

    // 2. Submit button click event (for AJAX, SPAs, Google Forms, Microsoft Forms, Workday)
    document.addEventListener(
      'click',
      (e) => {
        if (!this.isEnabledOnSite) return;
        const target = e.composedPath()[0] as HTMLElement;
        if (!target || !target.tagName || !target.isConnected) return;
        const btn = target.closest?.<HTMLElement>('button, input[type="submit"], [role="button"]');
        if (!btn) return;
        markAsPasswordElement(btn);
        if (btn.matches?.(':disabled, [aria-disabled="true"]')) return;

        const text = (btn.textContent || (btn as HTMLInputElement).value || btn.getAttribute('aria-label') || '').toLowerCase();
        const isSubmitBtn =
          btn.getAttribute('type') === 'submit' ||
          btn.getAttribute('data-automation-id') === 'submitButton' ||
          btn.getAttribute('jsname') === 'M22Tomato' ||
          /\b(?:submit|apply\s*now|send\s*application|complete\s*application|submit\s*application)\b/i.test(text);

        if (isSubmitBtn) {
          // Delay briefly to allow input values to finalize
          setTimeout(() => {
            this.handleSubmissionEvent();
          }, 200);
        }
      },
      true
    );
  }

  private async handleSubmissionEvent() {
    if (!this.isEnabledOnSite) return;
    // If the form has active validation errors, do not mark as submitted
    const hasActiveErrors = document.querySelector(
      '[role="alert"], [aria-invalid="true"], [data-automation-id="validationError"], .RHiDh, .office-form-validation-error, .error-message:not(:empty)'
    );
    if (hasActiveErrors) {
      return;
    }

    const detected = this.adapter.detectFields(document);
    const filledCount = detected.filter(f => f.currentValue !== '' && f.currentValue !== false && f.currentValue !== undefined).length;
    const currentDraft = draftManager.getCurrentDraft();
    const answersCount = Object.keys(currentDraft?.formAnswers || {}).length;

    // Do not record submission if no fields are filled and no draft answers exist
    if (filledCount === 0 && answersCount === 0) {
      return;
    }

    const newlyLearned = await this.learnFromCurrentForm();
    await draftManager.markSubmitted(filledCount);
    this.totalAppliesCount = await getUniqueAppliesCount().catch(() => this.totalAppliesCount + 1);
    const toastMsg = newlyLearned > 0
      ? `Application saved. Learned ${newlyLearned} new answer${newlyLearned === 1 ? '' : 's'} for future forms.`
      : 'Application saved.';
    this.showToast(toastMsg, 'success');
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        Promise.resolve(
          chrome.runtime.sendMessage({
            type: 'AUTOFILLBOT_SUBMISSION_RECORDED',
            url: window.location.href,
            portal: this.adapter.name,
            totalApplies: this.totalAppliesCount,
          })
        ).catch(() => {});
      } catch {}
    }
    this.updateWidgetState();
  }

  private setupPostSubmissionObserver() {
    this.detectPostSubmissionConfirmation();

    if (this.postSubmitObserver) return;
    try {
      this.postSubmitObserver = new MutationObserver(() => {
        this.detectPostSubmissionConfirmation();
      });
      this.postSubmitObserver.observe(document.body || document.documentElement, {
        childList: true,
        subtree: true,
      });
    } catch {}
  }

  private async detectPostSubmissionConfirmation() {
    const isSubmitted =
      (typeof (this.adapter as any).isSubmitted === 'function' && (this.adapter as any).isSubmitted(document)) ||
      document.body?.textContent?.includes('Your response has been recorded') ||
      document.body?.textContent?.includes('Thanks! Your response was submitted');

    if (isSubmitted) {
      const current = draftManager.getCurrentDraft();
      if (current && current.status !== 'submitted') {
        await draftManager.markSubmitted();
        this.totalAppliesCount = await getUniqueAppliesCount().catch(() => this.totalAppliesCount + 1);
        if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
          try {
            Promise.resolve(
              chrome.runtime.sendMessage({
                type: 'AUTOFILLBOT_SUBMISSION_RECORDED',
                url: window.location.href,
                portal: this.adapter.name,
                totalApplies: this.totalAppliesCount,
              })
            ).catch(() => {});
          } catch {}
        }
        this.updateWidgetState();
      }
    }
  }

  private getSelector(el: HTMLElement): string {
    return generateUniqueSelector(el);
  }

  /**
   * Fast progressive autofill through dynamic form fields.
   */
  async executeFastAutofill() {
    await this.ready;
    if (!this.isEnabledOnSite) return { success: false, error: 'Enable this site first.' };
    this.showToast('Filling empty fields on this step...', 'info');
    try {
      const summary = await this.fillSession.run(getAutofillProfile, document);
      this.showToast(`Filled ${summary.filled} field${summary.filled === 1 ? '' : 's'} on this step. Existing answers preserved.`, 'success');
      this.updateWidgetState();
      return { success: true, filled: summary.filled, skipped: summary.skipped, unresolved: summary.unresolved };
    } catch {
      this.showToast('Could not complete this fill. Your existing answers are preserved.', 'warning');
      return { success: false, error: 'Could not load your profile or fill this step.' };
    }
  }

  /**
   * Render floating badge inside Shadow DOM
   */
  private renderWidget() {
    const root = this.ensureShadowRoot();

    if (this.widgetRoot) {
      this.widgetRoot.remove();
    }

    this.widgetRoot = document.createElement('div');
    this.widgetRoot.id = 'autofillbot-widget-root';

    const draft = draftManager.getCurrentDraft();
    const savedCount = draft ? Object.keys(draft.formAnswers).length : 0;
    const detected = this.adapter.detectFields(document);

    this.widgetRoot.innerHTML = `
      <div id="autofillbot-panel" class="autofillbot-panel" style="display: ${this.isPanelOpen ? 'flex' : 'none'};">
        <div class="autofillbot-panel-header">
          <div style="display:flex; align-items:center; gap:8px;">
            <div class="autofillbot-pulse-dot"></div>
            <strong style="font-size:13px; font-weight:600; color:#0f172a;">AutoFillBot</strong>
          </div>
          <span style="font-size:10px; font-weight:600; background:#f1f5f9; color:#475569; padding:2px 8px; border-radius:999px; border:1px solid #e2e8f0;">
            ${escapeHtml(getDisplayPortalName(this.adapter.name))}
          </span>
        </div>
        <div class="autofillbot-panel-body">
          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:8px 12px; font-size:12px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:3px;">
              <span style="color:#64748b;">Questions found:</span>
              <strong id="autofillbot-stat-detected" style="color:#0f172a; font-family:monospace;">${detected.length}</strong>
            </div>
            <div style="display:flex; justify-content:space-between; margin-bottom:3px;">
              <span style="color:#64748b;">Saved answers:</span>
              <strong id="autofillbot-stat-saved" style="color:#0f766e; font-family:monospace;">${savedCount}</strong>
            </div>
            <div style="display:flex; justify-content:space-between; margin-bottom:3px;">
              <span style="color:#64748b;">Learned responses:</span>
              <strong id="autofillbot-stat-learned" style="color:#0f766e; font-family:monospace;">${this.learnedAnswersCount}</strong>
            </div>
            <div style="display:flex; justify-content:space-between; padding-top:3px; border-top:1px solid #e2e8f0;">
              <span style="color:#64748b;">Total applies:</span>
              <strong id="autofillbot-stat-applies" style="color:#047857; font-family:monospace;">${this.totalAppliesCount}</strong>
            </div>
          </div>

          <button id="autofillbot-fast-autofill-btn" class="autofillbot-btn-primary">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            Fill Form
          </button>

          <button id="autofillbot-review-btn" class="autofillbot-btn-secondary">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
            Review & Fill
          </button>

          <button id="autofillbot-restore-btn" class="autofillbot-btn-secondary" style="display: ${savedCount > 0 ? 'flex' : 'none'};">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
            <span id="autofillbot-restore-text">Restore Answers (${savedCount})</span>
          </button>

          <button id="autofillbot-dashboard-btn" class="autofillbot-btn-secondary">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>
            Open Dashboard
          </button>
        </div>
      </div>

      <div style="display:flex; align-items:center; gap:6px;">
        <button id="autofillbot-badge-toggle" class="autofillbot-badge-btn" title="Toggle AutoFillBot Assistant" aria-label="Toggle AutoFillBot Assistant">
          <div class="autofillbot-pulse-dot"></div>
          <span>AutoFillBot</span>
          ${savedCount > 0 ? `<span style="background:rgba(255,255,255,0.18); padding:1px 6px; border-radius:999px; font-size:10px; font-family:monospace;">${savedCount}</span>` : ''}
        </button>
        <button id="autofillbot-badge-dismiss" title="Hide assistant" aria-label="Dismiss AutoFillBot Assistant" style="background:#0f172a; color:#cbd5e1; border:1px solid #334155; border-radius:999px; width:22px; height:22px; display:flex; align-items:center; justify-content:center; cursor:pointer; padding:0; box-shadow:0 2px 4px rgba(0,0,0,0.2);">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
    `;

    root.appendChild(this.widgetRoot);

    // Event handlers inside Shadow DOM
    const badgeBtn = this.widgetRoot.querySelector('#autofillbot-badge-toggle');
    badgeBtn?.addEventListener('click', () => {
      this.isPanelOpen = !this.isPanelOpen;
      const panel = this.widgetRoot?.querySelector('#autofillbot-panel') as HTMLElement | null;
      if (panel) panel.style.display = this.isPanelOpen ? 'flex' : 'none';
      if (this.isPanelOpen) {
        this.refreshPanelInfo();
      }
    });

    const dismissBtn = this.widgetRoot.querySelector('#autofillbot-badge-dismiss');
    dismissBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hideWidget();
    });

    const fastAutofillBtn = this.widgetRoot.querySelector('#autofillbot-fast-autofill-btn');
    fastAutofillBtn?.addEventListener('click', () => {
      this.executeFastAutofill();
    });

    const reviewBtn = this.widgetRoot.querySelector('#autofillbot-review-btn');
    reviewBtn?.addEventListener('click', () => {
      this.openAutofillPreview();
    });

    const restoreBtn = this.widgetRoot.querySelector('#autofillbot-restore-btn');
    restoreBtn?.addEventListener('click', () => {
      this.handleRestore();
    });

    const dashboardBtn = this.widgetRoot.querySelector('#autofillbot-dashboard-btn');
    dashboardBtn?.addEventListener('click', () => {
      chrome.runtime?.sendMessage?.({ type: 'AUTOFILLBOT_OPEN_DASHBOARD' });
    });
  }

  private async refreshPanelInfo() {
    const draft = draftManager.getCurrentDraft();
    const savedCount = draft ? Object.keys(draft.formAnswers).length : 0;
    const detected = this.adapter.detectFields(document);

    try {
      const [applies, profile] = await Promise.all([
        getUniqueAppliesCount().catch(() => this.totalAppliesCount),
        getAutofillProfile().catch(() => null),
      ]);
      this.totalAppliesCount = applies;
      if (profile) {
        this.learnedAnswersCount = Object.keys(profile.commonQuestions?.customAnswers || {}).length;
      }
    } catch {}

    const detectedEl = this.widgetRoot?.querySelector('#autofillbot-stat-detected');
    if (detectedEl) detectedEl.textContent = String(detected.length);

    const savedEl = this.widgetRoot?.querySelector('#autofillbot-stat-saved');
    if (savedEl) savedEl.textContent = String(savedCount);

    const learnedEl = this.widgetRoot?.querySelector('#autofillbot-stat-learned');
    if (learnedEl) learnedEl.textContent = String(this.learnedAnswersCount);

    const appliesEl = this.widgetRoot?.querySelector('#autofillbot-stat-applies');
    if (appliesEl) appliesEl.textContent = String(this.totalAppliesCount);

    const restoreBtn = this.widgetRoot?.querySelector('#autofillbot-restore-btn') as HTMLElement | null;
    const restoreText = this.widgetRoot?.querySelector('#autofillbot-restore-text');
    if (restoreBtn) {
      restoreBtn.style.display = savedCount > 0 ? 'flex' : 'none';
      if (restoreText) {
        restoreText.textContent = `Restore Answers (${savedCount})`;
      }
    }

    const badge = this.widgetRoot?.querySelector('#autofillbot-badge-toggle');
    if (badge) {
      badge.innerHTML = `
        <div class="autofillbot-pulse-dot"></div>
        <span>AutoFillBot</span>
        ${savedCount > 0 ? `<span style="background:rgba(255,255,255,0.18); padding:1px 6px; border-radius:999px; font-size:10px; font-family:monospace;">${savedCount}</span>` : ''}
      `;
    }
  }

  private updateWidgetState() {
    if (this.widgetRoot && this.widgetRoot.parentElement) {
      this.refreshPanelInfo();
    }
  }

  public toggleWidget() {
    if (this.widgetRoot && this.widgetRoot.parentElement) {
      this.hideWidget();
    } else {
      this.renderWidget();
    }
  }

  public hideWidget() {
    if (this.widgetRoot) {
      this.widgetRoot.remove();
      this.widgetRoot = null;
    }
    this.isPanelOpen = false;
  }

  /**
   * Helper to bind Escape key and backdrop-click dismissal for in-page modals
   */
  private bindModalDismiss(backdrop: HTMLElement, onClose?: () => void): () => void {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        cleanup();
      }
    };

    const handleBackdropClick = (e: MouseEvent) => {
      if (e.target === backdrop) {
        cleanup();
      }
    };

    const cleanup = () => {
      document.removeEventListener('keydown', handleKeyDown);
      backdrop.removeEventListener('click', handleBackdropClick);
      backdrop.remove();
      onClose?.();
    };

    document.addEventListener('keydown', handleKeyDown);
    backdrop.addEventListener('click', handleBackdropClick);

    return cleanup;
  }

  /**
   * Field Mapping Review Modal
   */
  private async openAutofillPreview() {
    await this.ready;
    if (!this.isEnabledOnSite) return;
    const page = capturePage(document);
    const profile = await getAutofillProfile();
    if (!profile) {
      this.showToast('Please complete your Candidate Profile first.', 'warning');
      return;
    }
    const root = this.ensureShadowRoot();
    const detected = this.adapter.detectFields(document);
    this.currentMappings = matchFieldsToProfile(detected, profile);

    const existingModal = root.querySelector('#autofillbot-mapping-modal');
    existingModal?.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'autofillbot-mapping-modal';
    backdrop.className = 'autofillbot-modal-backdrop';

    const highConfidence = this.currentMappings.filter(m => m.confidence === 'HIGH');

    backdrop.innerHTML = `
      <div class="autofillbot-modal" role="dialog" aria-modal="true" aria-labelledby="autofillbot-review-modal-title">
        <div class="autofillbot-modal-header">
          <div>
            <h3 id="autofillbot-review-modal-title" style="margin:0; font-size:14px; color:#0f172a; font-weight:600;">Review answers before filling</h3>
            <p style="margin:2px 0 0 0; font-size:11px; color:#64748b;">Verify and select which candidate answers to inject into this form.</p>
          </div>
          <button id="autofillbot-modal-close" style="background:none; border:none; cursor:pointer; padding:4px; border-radius:6px; color:#94a3b8; display:flex; align-items:center; justify-content:center;" title="Close" aria-label="Close dialog">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <div class="autofillbot-modal-body">
          <div style="margin-bottom:12px; background:#f0fdf4; border:1px solid #bbf7d0; padding:9px 12px; border-radius:8px; font-size:11px; color:#166534; display:flex; align-items:center; gap:8px;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
            <span><strong>${highConfidence.length} fields ready to fill.</strong> Passwords and security codes are strictly excluded.</span>
          </div>

          <table style="width:100%; border-collapse:collapse; font-size:12px;">
            <thead>
              <tr style="border-bottom:1px solid #e2e8f0; background:#f8fafc; text-align:left; color:#475569; font-size:11px;">
                <th style="padding:8px 10px; width:36px;">Fill</th>
                <th style="padding:8px 10px;">Question</th>
                <th style="padding:8px 10px;">Candidate answer</th>
                <th style="padding:8px 10px; width:70px;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${this.currentMappings
                .map((m, idx) => {
                  const isChecked = m.confidence === 'HIGH' && m.mappedValue;
                  const confLabel = m.confidence === 'HIGH' ? 'Ready' : (m.confidence === 'MEDIUM' ? 'Check' : 'Review');
                  const confColor = m.confidence === 'HIGH' ? '#0f766e' : (m.confidence === 'MEDIUM' ? '#d97706' : '#64748b');
                  const confBg = m.confidence === 'HIGH' ? '#f0fdfa' : (m.confidence === 'MEDIUM' ? '#fffbeb' : '#f8fafc');
                  const confBorder = m.confidence === 'HIGH' ? '#ccfbf1' : (m.confidence === 'MEDIUM' ? '#fef3c7' : '#e2e8f0');
                  return `
                    <tr style="border-bottom:1px solid #f1f5f9; ${m.status === 'skipped' ? 'opacity:0.5;' : ''}">
                      <td style="padding:8px 10px;">
                        <input type="checkbox" id="autofillbot-chk-${idx}" ${isChecked ? 'checked' : ''} ${m.status === 'skipped' ? 'disabled' : ''} style="cursor:pointer;" />
                      </td>
                      <td style="padding:8px 10px;">
                        <strong style="color:#0f172a; font-weight:500;">${escapeHtml(formatFieldLabel(m.fieldLabel, m.fieldName))}</strong>
                      </td>
                      <td style="padding:8px 10px; max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                        ${m.mappedValue ? `<span style="color:#0f172a; font-weight:500;">${escapeHtml(String(m.mappedValue))}</span>` : '<em style="color:#94a3b8;">Not provided</em>'}
                      </td>
                      <td style="padding:8px 10px;">
                        <span style="font-weight:600; color:${confColor}; background:${confBg}; border:1px solid ${confBorder}; padding:2px 6px; border-radius:4px; font-size:10px;">${confLabel}</span>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="autofillbot-modal-footer">
          <button id="autofillbot-modal-cancel" class="autofillbot-btn-secondary" style="width:auto; padding:6px 14px;">Cancel</button>
          <button id="autofillbot-modal-confirm" class="autofillbot-btn-primary" style="width:auto; padding:6px 16px;">
            Fill Selected Answers
          </button>
        </div>
      </div>
    `;

    root.appendChild(backdrop);

    // Modal listeners with Escape & backdrop dismiss
    const closeDialog = this.bindModalDismiss(backdrop);
    backdrop.querySelector('#autofillbot-modal-close')?.addEventListener('click', () => closeDialog());
    backdrop.querySelector('#autofillbot-modal-cancel')?.addEventListener('click', () => closeDialog());

    backdrop.querySelector('#autofillbot-modal-confirm')?.addEventListener('click', async () => {
      const confirmedMappings: FieldMapping[] = [];
      this.currentMappings.forEach((m, idx) => {
        const chk = backdrop.querySelector(`#autofillbot-chk-${idx}`) as HTMLInputElement | null;
        if (chk && chk.checked) {
          confirmedMappings.push(m);
        } else {
          m.status = 'skipped';
        }
      });

      closeDialog();

      const summary = await fillFormFields(confirmedMappings, document, { isCurrent: () => this.isEnabledOnSite && page.isCurrent() });
      this.showToast(`Filled ${summary.filled} fields into form.`, 'success');
      this.updateWidgetState();
    });
  }

  /**
   * Restore Saved Draft
   */
  private async handleRestore() {
    await this.openRestorationPreview();
  }

  /**
   * Dedicated Draft Restoration Preview Modal
   */
  private async openRestorationPreview() {
    if (!this.isEnabledOnSite) return;
    const page = capturePage(document);
    const root = this.ensureShadowRoot();
    const draft = draftManager.getCurrentDraft();
    if (!draft || Object.keys(draft.formAnswers).length === 0) {
      this.showToast('No saved answers to restore for this page.', 'warning');
      return;
    }

    const existing = root.querySelector('#autofillbot-restore-modal');
    existing?.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'autofillbot-restore-modal';
    backdrop.className = 'autofillbot-modal-backdrop';

    const entries = Object.entries(draft.formAnswers);

    backdrop.innerHTML = `
      <div class="autofillbot-modal" role="dialog" aria-modal="true" aria-labelledby="autofillbot-restore-modal-title">
        <div class="autofillbot-modal-header">
          <div>
            <h3 id="autofillbot-restore-modal-title" style="margin:0; font-size:14px; color:#0f172a; font-weight:600;">Restore saved answers</h3>
            <p style="margin:2px 0 0 0; font-size:11px; color:#64748b;">
              Review preserved answers from <strong>${escapeHtml(getDisplayPortalName(draft.portalName))}</strong> before restoring.
            </p>
          </div>
          <button id="autofillbot-restore-close" style="background:none; border:none; cursor:pointer; padding:4px; border-radius:6px; color:#94a3b8; display:flex; align-items:center; justify-content:center;" title="Close" aria-label="Close dialog">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <div class="autofillbot-modal-body">
          <div style="margin-bottom:12px; background:#f0fdf4; border:1px solid #bbf7d0; padding:9px 12px; border-radius:8px; font-size:11px; color:#166534; display:flex; align-items:center; gap:8px;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
            <span><strong>${entries.length} answers preserved</strong> from your previous form session.</span>
          </div>

          <table style="width:100%; border-collapse:collapse; font-size:12px;">
            <thead>
              <tr style="border-bottom:1px solid #e2e8f0; background:#f8fafc; text-align:left; color:#475569; font-size:11px;">
                <th style="padding:8px 10px; width:36px;">Fill</th>
                <th style="padding:8px 10px;">Question</th>
                <th style="padding:8px 10px;">Preserved answer</th>
              </tr>
            </thead>
            <tbody>
              ${entries
                .map(([key, item], idx) => {
                  const displayVal = item.value === true ? 'Checked' : (item.value === false ? 'Unchecked' : String(item.value));
                  return `
                    <tr style="border-bottom:1px solid #f1f5f9;">
                      <td style="padding:8px 10px;">
                        <input type="checkbox" id="autofillbot-res-chk-${idx}" checked data-key="${escapeHtml(key)}" style="cursor:pointer;" />
                      </td>
                      <td style="padding:8px 10px;">
                        <strong style="color:#0f172a; font-weight:500;">${escapeHtml(formatFieldLabel(item.label, item.fieldName, key))}</strong>
                      </td>
                      <td style="padding:8px 10px; max-width:260px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                        <span style="background:#f1f5f9; border:1px solid #e2e8f0; padding:2px 6px; border-radius:4px; color:#0f766e; font-weight:500; font-family:monospace;">${escapeHtml(displayVal)}</span>
                      </td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="autofillbot-modal-footer">
          <button id="autofillbot-restore-cancel" class="autofillbot-btn-secondary" style="width:auto; padding:6px 14px;">Cancel</button>
          <button id="autofillbot-restore-confirm" class="autofillbot-btn-primary" style="width:auto; padding:6px 16px;">
            Restore Selected Answers
          </button>
        </div>
      </div>
    `;

    root.appendChild(backdrop);

    const closeDialog = this.bindModalDismiss(backdrop);
    backdrop.querySelector('#autofillbot-restore-close')?.addEventListener('click', () => closeDialog());
    backdrop.querySelector('#autofillbot-restore-cancel')?.addEventListener('click', () => closeDialog());

    backdrop.querySelector('#autofillbot-restore-confirm')?.addEventListener('click', async () => {
      const selectedAnswers: Record<string, SavedFieldAnswer> = {};
      entries.forEach(([key, item], idx) => {
        const chk = backdrop.querySelector(`#autofillbot-res-chk-${idx}`) as HTMLInputElement | null;
        if (chk && chk.checked) {
          selectedAnswers[key] = item;
        }
      });

      closeDialog();

      const count = await restoreCurrentPage(selectedAnswers, document, () => this.isEnabledOnSite && page.isCurrent());
      this.showToast(`Restored ${count} answers.`, 'success');
      this.updateWidgetState();
    });
  }

  /**
   * Non-blocking In-Page Toast Notification (Rendered securely in Shadow DOM)
   */
  private showToast(message: string, type: 'success' | 'warning' | 'info' = 'info') {
    const root = this.ensureShadowRoot();
    const existing = root.querySelector('#autofillbot-toast');
    existing?.remove();

    const toast = document.createElement('div');
    toast.id = 'autofillbot-toast';
    toast.className = 'autofillbot-toast';
    const bg = type === 'success' ? '#0f172a' : (type === 'warning' ? '#78350f' : '#0f172a');
    toast.style.background = bg;

    const iconSvg = type === 'success'
      ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
      : (type === 'warning'
        ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
        : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>');

    toast.innerHTML = `
      <span style="display:flex; align-items:center; justify-content:center; flex-shrink:0;">${iconSvg}</span>
      <span style="font-size:12px; font-weight:500;">${escapeHtml(message)}</span>
    `;

    root.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 250);
    }, 3500);
  }

  /**
   * Session Expiration Notification Modal
   */
  private renderSessionExpiredModal(event: SessionExpirationEvent) {
    if (
      !this.isEnabledOnSite ||
      !event.answersCount ||
      event.answersCount <= 0 ||
      isExcludedDomain(window.location.href)
    ) {
      return;
    }

    const root = this.ensureShadowRoot();
    const existing = root.querySelector('#autofillbot-expired-modal');
    existing?.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'autofillbot-expired-modal';
    backdrop.className = 'autofillbot-modal-backdrop';

    backdrop.innerHTML = `
      <div class="autofillbot-modal" role="dialog" aria-modal="true" aria-labelledby="autofillbot-expired-modal-title" style="max-width:500px;">
        <div class="autofillbot-modal-header" style="background:#fef2f2; border-bottom:1px solid #fee2e2;">
          <div style="display:flex; align-items:center; gap:8px;">
            <div style="width:24px; height:24px; border-radius:6px; background:#fee2e2; display:flex; align-items:center; justify-content:center; color:#dc2626; flex-shrink:0;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            </div>
            <h3 id="autofillbot-expired-modal-title" style="margin:0; font-size:14px; color:#991b1b; font-weight:600;">Session Expired</h3>
          </div>
          <button id="autofillbot-exp-close" style="background:none; border:none; cursor:pointer; padding:4px; border-radius:6px; color:#ef4444; display:flex; align-items:center; justify-content:center;" title="Close" aria-label="Close dialog">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <div class="autofillbot-modal-body" style="padding:18px;">
          <div style="margin-bottom:12px;">
            <p style="margin:0 0 8px 0; font-size:13px; color:#0f172a; line-height:1.5;">
              <strong>Your answers are safely preserved.</strong> The career portal session timed out, but AutoFillBot saved all <strong>${escapeHtml(event.answersCount)} answers</strong> you entered.
            </p>
            <p style="margin:0; font-size:12px; color:#64748b; line-height:1.4;">
              Please log in again. When you return to this form, you can restore all your saved answers with one click.
            </p>
          </div>
        </div>

        <div class="autofillbot-modal-footer">
          <button id="autofillbot-exp-dismiss" class="autofillbot-btn-secondary" style="width:auto; padding:6px 14px;">Close</button>
          <button id="autofillbot-relogin-btn" class="autofillbot-btn-primary" style="width:auto; padding:6px 16px;">
            Sign-in instructions
          </button>
        </div>
      </div>
    `;

    root.appendChild(backdrop);

    const closeDialog = this.bindModalDismiss(backdrop);
    backdrop.querySelector('#autofillbot-exp-close')?.addEventListener('click', () => closeDialog());
    backdrop.querySelector('#autofillbot-exp-dismiss')?.addEventListener('click', () => closeDialog());
    backdrop.querySelector('#autofillbot-relogin-btn')?.addEventListener('click', () => {
      closeDialog();
      this.showToast('Sign in using the website controls, then return to this step.', 'info');
    });
  }
}

// Start content script
const contentGlobal = globalThis as typeof globalThis & { __autofillbotContent?: AutoFillBotContentScript };
if (!contentGlobal.__autofillbotContent) {
  const contentScript = new AutoFillBotContentScript();
  contentGlobal.__autofillbotContent = contentScript;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { contentScript.ready = contentScript.init(); });
  else contentScript.ready = contentScript.init();
}
