import { restoreCurrentPage } from '../autofill/restoreCurrentPage';
import { BaseAdapter } from './BaseAdapter';
import type { DetectedField, SavedFieldAnswer } from '../../types';
import { detectFormFields } from '../autofill/fieldDetector';

export class MicrosoftFormsAdapter extends BaseAdapter {
  readonly name = 'Microsoft Forms Adapter';

  matches(url: string): boolean {
    const lower = url.toLowerCase();
    if (lower.includes('forms.office.com') || lower.includes('forms.microsoft.com')) {
      return true;
    }
    if (typeof document !== 'undefined') {
      const msForm = document.querySelector('[data-automation-id="questionItem"], .office-form');
      if (msForm) return true;
    }
    return false;
  }

  detectFields(root: Document | HTMLElement = document): DetectedField[] {
    return detectFormFields(root);
  }

  isSessionExpired(doc: Document = document): boolean {
    const text = doc.body?.textContent?.toLowerCase() || '';
    if (
      text.includes('session timed out') ||
      text.includes('session expired') ||
      text.includes('sign in to your work or school account')
    ) {
      const inputs = doc.querySelectorAll('input:not([type="hidden"]), textarea, [role="radio"]');
      if (inputs.length === 0) return true;
    }
    return false;
  }

  isSubmitted(doc: Document = document): boolean {
    const text = doc.body?.textContent || '';
    const thankYouEl = doc.querySelector(
      '[data-automation-id="thankYouMessage"], .office-form-submitted-page, [data-automation-id="submitAnother"]'
    );
    if (
      thankYouEl !== null ||
      text.includes('Thanks! Your response was submitted') ||
      text.includes('Your response was submitted') ||
      text.includes('response was submitted') ||
      text.includes('Submit another response')
    ) {
      return true;
    }
    return false;
  }

  getPortalInfo(doc: Document = document): { portalName: string; companyName?: string; jobTitle: string; jobId?: string } {
    let jobTitle = 'Microsoft Form Application';
    const titleEl = doc.querySelector(
      '[data-automation-id="formTitle"], .office-form-title, .form-header-title, h1'
    );
    if (titleEl && titleEl.textContent?.trim()) {
      jobTitle = titleEl.textContent.trim();
    } else if (doc.title) {
      jobTitle = doc.title.replace(/\s*-\s*Microsoft Forms$/i, '').trim();
    }

    return {
      portalName: 'Microsoft Forms',
      jobTitle,
    };
  }

  async restoreAnswers(answers: Record<string, SavedFieldAnswer>, root: Document | HTMLElement = document): Promise<number> {
    return restoreCurrentPage(answers, root);
  }
}
