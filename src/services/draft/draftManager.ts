import type { ApplicationDraft, SavedFieldAnswer } from '../../types';
import { db, saveApplicationDraft, getDraftByUrl, recordSubmission, applicationUrl } from '../db';
import { AdapterFactory } from '../adapters/AdapterFactory';
import { isSensitiveText } from '../autofill/domSafety';

export class DraftManager {
  private currentDraft: ApplicationDraft | null = null;
  private debounceTimers: Map<string, number> = new Map();
  private reconciliationInterval: number | null = null;
  private changeListeners: Array<(draft: ApplicationDraft) => void> = [];

  /**
   * Initialize or resume draft for the current page
   */
  async init(url: string = window.location.href, doc: Document = document): Promise<ApplicationDraft> {
    const adapter = AdapterFactory.getAdapter(url);
    const info = adapter.getPortalInfo(doc);

    let existing = await getDraftByUrl(url);

    if (!existing) {
      const cleanUrl = applicationUrl(url);
      const draftId = `draft_${encodeURIComponent(info.portalName)}_${crypto.randomUUID()}`;
      existing = {
        id: draftId,
        portalName: info.portalName,
        companyName: info.companyName || info.portalName,
        jobTitle: info.jobTitle,
        jobId: info.jobId,
        url: cleanUrl,
        domain: window.location.hostname,
        formAnswers: {},
        status: 'in_progress',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastSavedTimestamp: Date.now(),
      };
      // Keep in memory; do not save to persistent DB until an answer is recorded or autofilled
    }

    this.currentDraft = existing;

    // Start periodic reconciliation every 10 seconds
    this.startReconciliation();

    return this.currentDraft;
  }

  getCurrentDraft(): ApplicationDraft | null {
    return this.currentDraft;
  }

  onDraftUpdated(listener: (draft: ApplicationDraft) => void) {
    this.changeListeners.push(listener);
    return () => {
      this.changeListeners = this.changeListeners.filter(l => l !== listener);
    };
  }

  private notifyListeners() {
    if (this.currentDraft) {
      for (const listener of this.changeListeners) {
        try {
          listener(this.currentDraft);
        } catch (e) {
          console.error('Error notifying draft listener', e);
        }
      }
    }
  }

  /**
   * Save answer with debouncing for typing, or immediate for selects/radios
   */
  saveAnswer(
    answer: SavedFieldAnswer,
    isImmediate: boolean = false
  ) {
    if (!this.currentDraft) return;
    if (
      String(answer.fieldType || '').toLowerCase() === 'password' ||
      isSensitiveText(`${answer.label || ''} ${answer.fieldId || ''} ${answer.fieldName || ''} ${answer.selector || ''}`)
    ) {
      return;
    }

    const identity = answer.selector || answer.fieldId || answer.fieldName || answer.label;
    const key = answer.pageKey ? `${answer.pageKey}::${identity}` : identity;

    if (isImmediate) {
      clearTimeout(this.debounceTimers.get(key));
      this.debounceTimers.delete(key);
      this.applyAnswer(key, answer);
    } else {
      // Clear existing debounce timer for this field
      if (this.debounceTimers.has(key)) {
        clearTimeout(this.debounceTimers.get(key));
      }

      const timer = window.setTimeout(() => {
        this.applyAnswer(key, answer);
        this.debounceTimers.delete(key);
      }, 300);

      this.debounceTimers.set(key, timer);
    }
  }

  private async applyAnswer(key: string, answer: SavedFieldAnswer) {
    if (!this.currentDraft) return;

    if (!this.currentDraft.formAnswers) {
      this.currentDraft.formAnswers = {};
    }

    this.currentDraft.formAnswers[key] = {
      ...answer,
      timestamp: Date.now(),
    };
    this.currentDraft.updatedAt = new Date().toISOString();
    this.currentDraft.lastSavedTimestamp = Date.now();

    await saveApplicationDraft(this.currentDraft);
    this.notifyListeners();
  }

  /**
   * Start periodic persistence reconciliation
   */
  private startReconciliation() {
    if (this.reconciliationInterval) return;
    this.reconciliationInterval = window.setInterval(async () => {
      if (this.currentDraft && Object.keys(this.currentDraft.formAnswers || {}).length > 0) {
        await saveApplicationDraft(this.currentDraft);
      }
    }, 10000);
  }

  /**
   * Stop timers and intervals
   */
  destroy() {
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.debounceTimers.clear();
    if (this.reconciliationInterval) {
      clearInterval(this.reconciliationInterval);
      this.reconciliationInterval = null;
    }
  }

  /**
   * Mark draft status as session expired
   */
  async markSessionExpired(): Promise<ApplicationDraft | null> {
    if (!this.currentDraft) {
      // Find latest draft for this domain
      const drafts = await db.applicationDrafts.orderBy('updatedAt').reverse().toArray();
      const matched = drafts.find(d => d.domain === window.location.hostname || window.location.href.includes(d.portalName.toLowerCase()));
      if (matched) {
        this.currentDraft = matched;
      }
    }

    if (this.currentDraft) {
      this.currentDraft.status = 'session_expired';
      this.currentDraft.updatedAt = new Date().toISOString();
      if (Object.keys(this.currentDraft.formAnswers || {}).length > 0) {
        await saveApplicationDraft(this.currentDraft);
      }
      this.notifyListeners();
    }

    return this.currentDraft;
  }

  /**
   * Mark draft as successfully submitted and record submission metrics
   */
  async markSubmitted(fieldsFilledCount?: number): Promise<ApplicationDraft | null> {
    if (!this.currentDraft) {
      const existing = await getDraftByUrl(window.location.href);
      if (existing) {
        this.currentDraft = existing;
      }
    }

    if (this.currentDraft) {
      if (this.currentDraft.status === 'submitted') {
        return this.currentDraft;
      }

      this.currentDraft.status = 'submitted';
      this.currentDraft.updatedAt = new Date().toISOString();
      await saveApplicationDraft(this.currentDraft);

      const count = fieldsFilledCount ?? Object.keys(this.currentDraft.formAnswers || {}).length;
      await recordSubmission({
        draftId: this.currentDraft.id,
        portalName: this.currentDraft.portalName,
        companyName: this.currentDraft.companyName,
        jobTitle: this.currentDraft.jobTitle,
        jobId: this.currentDraft.jobId,
        url: this.currentDraft.url,
        domain: this.currentDraft.domain,
        fieldsFilledCount: count,
      });

      this.notifyListeners();
    }
    return this.currentDraft;
  }

  /**
   * Restore draft answers into the active DOM
   */
  async restoreIntoPage(doc: Document = document): Promise<number> {
    if (!this.currentDraft) return 0;
    const adapter = AdapterFactory.getAdapter(window.location.href);
    const restoredCount = await adapter.restoreAnswers(this.currentDraft.formAnswers, doc);

    // Update status to in_progress
    this.currentDraft.status = 'in_progress';
    this.currentDraft.updatedAt = new Date().toISOString();
    await saveApplicationDraft(this.currentDraft);
    this.notifyListeners();

    return restoredCount;
  }

  /**
   * Clear current in-memory draft and debounce timers
   */
  clearCurrentDraft() {
    this.currentDraft = null;
    this.debounceTimers.forEach(t => clearTimeout(t));
    this.debounceTimers.clear();
  }
}

export const draftManager = new DraftManager();
