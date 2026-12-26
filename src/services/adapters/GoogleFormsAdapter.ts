import { restoreCurrentPage } from '../autofill/restoreCurrentPage';
import { BaseAdapter } from './BaseAdapter';
import type { DetectedField, SavedFieldAnswer } from '../../types';
import { detectFormFields } from '../autofill/fieldDetector';

export class GoogleFormsAdapter extends BaseAdapter {
  readonly name = 'Google Forms Adapter';

  matches(url: string): boolean {
    const lower = url.toLowerCase();
    if (lower.includes('docs.google.com/forms') || lower.includes('forms.gle')) {
      return true;
    }
    // Also match embedded Google Forms in iframes or pages
    if (typeof document !== 'undefined') {
      const formEl = document.querySelector('form[action*="formResponse"], .freebirdFormviewerViewFormContent, .m2');
      if (formEl) return true;
    }
    return false;
  }

  detectFields(root: Document | HTMLElement = document): DetectedField[] {
    // Utilize deep form detection with Google Forms specific heuristics
    return detectFormFields(root);
  }

  isSessionExpired(doc: Document = document): boolean {
    const text = doc.body?.textContent?.toLowerCase() || '';
    // Google Forms permission or sign-in blocks
    if (
      text.includes('you need permission') ||
      text.includes('this form is no longer accepting responses') ||
      text.includes('sign in to your google account to view')
    ) {
      const inputs = doc.querySelectorAll('input:not([type="hidden"]), textarea, [role="radio"]');
      if (inputs.length === 0) return true;
    }
    return false;
  }

  isSubmitted(doc: Document = document): boolean {
    const text = doc.body?.textContent || '';
    const confirmationEl = doc.querySelector(
      '.vHW8Bg, .freebirdFormviewerViewResponseConfirmationMessage, [role="heading"] + div'
    );
    if (
      confirmationEl?.textContent?.includes('Your response has been recorded') ||
      confirmationEl !== null ||
      text.includes('Your response has been recorded') ||
      text.includes('response has been recorded') ||
      text.includes('Submit another response')
    ) {
      return true;
    }

    if (typeof window !== 'undefined' && window.location.href.includes('/formResponse')) {
      const inputs = doc.querySelectorAll('input:not([type="hidden"]), textarea, [role="radio"]');
      if (inputs.length === 0) return true;
    }

    return false;
  }

  getPortalInfo(doc: Document = document): { portalName: string; companyName?: string; jobTitle: string; jobId?: string } {
    let jobTitle = 'Google Form Application';
    const titleEl = doc.querySelector('.F9vfv, [role="heading"][aria-level="1"], .freebirdFormviewerViewHeaderTitle, h1');
    if (titleEl && titleEl.textContent?.trim()) {
      jobTitle = titleEl.textContent.trim();
    } else if (doc.title) {
      jobTitle = doc.title.replace(/\s*-\s*Google Forms$/i, '').trim();
    }

    return {
      portalName: 'Google Forms',
      jobTitle,
    };
  }

  async restoreAnswers(answers: Record<string, SavedFieldAnswer>, root: Document | HTMLElement = document): Promise<number> {
    return restoreCurrentPage(answers, root);
  }
}
