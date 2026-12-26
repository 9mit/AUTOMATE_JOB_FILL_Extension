import { AdapterFactory } from '../adapters/AdapterFactory';
import { draftManager } from './draftManager';
import type { SessionExpirationEvent } from '../../types';

export class SessionExpiryDetector {
  private isChecking = false;
  private hasReported = false;
  private intervalId: number | null = null;
  private listeners: Array<(event: SessionExpirationEvent) => void> = [];

  start(doc: Document = document) {
    this.check(doc);

    // Periodic check every 3 seconds
    if (!this.intervalId) {
      this.intervalId = window.setInterval(() => {
        this.check(doc);
      }, 3000);
    }
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.listeners = [];
    this.hasReported = false;
  }

  clearListeners() {
    this.listeners = [];
  }

  onExpired(callback: (event: SessionExpirationEvent) => void) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  check(doc: Document = document): boolean {
    if (this.isChecking || this.hasReported) return false;

    // Only monitor session expiry if there are active draft answers saved to safeguard
    const currentDraft = draftManager.getCurrentDraft();
    const answersCount = currentDraft ? Object.keys(currentDraft.formAnswers || {}).length : 0;
    if (answersCount <= 0) {
      return false;
    }

    this.isChecking = true;

    try {
      const adapter = AdapterFactory.getAdapter(window.location.href);
      const isExpired = adapter.isSessionExpired(doc);

      if (isExpired) {
        this.hasReported = true;
        this.handleExpiration(adapter.name);
        return true;
      }
    } finally {
      this.isChecking = false;
    }

    return false;
  }

  private async handleExpiration(portalName: string) {
    const draft = await draftManager.markSessionExpired();
    const count = draft ? Object.keys(draft.formAnswers || {}).length : 0;

    // Do not notify or show session expired modals if no draft answers were ever saved
    if (count <= 0) {
      return;
    }

    console.warn(`AutoFillBot: Session expiration detected on ${portalName}! Safeguarding ${count} draft answers.`);

    const event: SessionExpirationEvent = {
      portal: portalName,
      detectedAt: new Date().toISOString(),
      url: window.location.href,
      draftId: draft?.id,
      answersCount: count,
      reason: 'Detected portal session timeout or error redirect.',
    };

    // Notify in-page listeners
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (e) {
        console.error('Error in session expiry listener', e);
      }
    }

    // Notify Chrome background worker
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        chrome.runtime.sendMessage({
          type: 'AUTOFILLBOT_SESSION_EXPIRED',
          payload: event,
        });
      } catch {
        // Ignored if background listener not ready
      }
    }
  }
}

export const sessionExpiryDetector = new SessionExpiryDetector();
