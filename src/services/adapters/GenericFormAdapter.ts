import { restoreCurrentPage } from '../autofill/restoreCurrentPage';
import { BaseAdapter } from './BaseAdapter';
import type { DetectedField, SavedFieldAnswer } from '../../types';
import { detectFormFields } from '../autofill/fieldDetector';
import { isJobRelatedUrl, isExcludedDomain } from '../db';

export class GenericFormAdapter extends BaseAdapter {
  readonly name = 'Generic Portal Adapter';

  matches(_url: string): boolean {
    return true; // Fallback for all websites
  }

  detectFields(root: Document | HTMLElement = document): DetectedField[] {
    return detectFormFields(root);
  }

  isSessionExpired(doc: Document = document): boolean {
    // If the page has 3 or more active form inputs, it is an active application form, not an error screen
    const activeInputs = doc.querySelectorAll('input:not([type="hidden"]), select, textarea').length;
    if (activeInputs >= 3) {
      return false;
    }

    const url = window.location.href.toLowerCase();

    // Random non-job websites must NEVER trigger session expiration
    if (isExcludedDomain(url) || isExcludedDomain(window.location.hostname) || !isJobRelatedUrl(url, window.location.hostname)) {
      return false;
    }
    const title = (doc.title || '').toLowerCase();
    const heading = (doc.querySelector('h1, h2, .error, .alert, [role="alert"]')?.textContent || '').toLowerCase();
    const text = (doc.body?.textContent || '').slice(0, 3000).toLowerCase();

    // Specific timeout keywords
    const timeoutKeywords = [
      'session expired',
      'session has expired',
      'your session has expired',
      'session timeout',
      'session timed out',
      'your session has ended',
      'logged out due to inactivity',
    ];

    const hasTimeoutText = timeoutKeywords.some(kw =>
      title.includes(kw) || heading.includes(kw) || (text.includes(kw) && text.length < 1500)
    );

    // Only match precise session-expiration paths, never arbitrary substrings like 'timeout'
    const hasTimeoutUrl = /(?:[/?#&]session[-_]?expired|\bsession[-_]?timeout\b)/i.test(url);

    if (hasTimeoutText || hasTimeoutUrl) {
      return true;
    }

    return false;
  }

  isSubmitted(doc: Document = document): boolean {
    const text = doc.body?.textContent?.toLowerCase() || '';
    const title = doc.title?.toLowerCase() || '';
    const url = window.location.href.toLowerCase();

    const submitConfirmationKeywords = [
      'application submitted',
      'application has been submitted',
      'successfully submitted',
      'your application was submitted',
      'thank you for applying',
      'thank you for your application',
      'we have received your application',
      'application complete',
      'application received',
      'your submission has been received',
      'submission successful',
    ];

    if (submitConfirmationKeywords.some(kw => text.includes(kw) || title.includes(kw))) {
      const inputs = doc.querySelectorAll('input:not([type="hidden"]), select, textarea, [role="radio"]');
      if (inputs.length < 3) {
        return true;
      }
    }

    if (
      url.includes('thank-you') ||
      url.includes('application-submitted') ||
      url.includes('confirmation') ||
      url.includes('submission-success')
    ) {
      const inputs = doc.querySelectorAll('input:not([type="hidden"]), select, textarea, [role="radio"]');
      if (inputs.length < 3) {
        return true;
      }
    }

    return false;
  }

  getPortalInfo(doc: Document = document): { portalName: string; companyName?: string; jobTitle: string; jobId?: string } {
    let jobTitle = 'Job Application';
    let jobId: string | undefined = undefined;

    // Look for common h1 or job title headers
    const titleEl = doc.querySelector(
      'h1, [data-automation-id="jobPostingHeader"], [data-testid="job-title"], .job-title, [class*="jobTitle"], .posting-headline h2, .app-title'
    );
    if (titleEl && titleEl.textContent?.trim()) {
      jobTitle = titleEl.textContent.trim();
    } else if (doc.title) {
      jobTitle = doc.title.split(/[-|]/)[0].trim();
    }

    let host = '';
    let pathname = '';
    try {
      host = window.location.hostname.replace(/^www\./, '');
      pathname = window.location.pathname;
    } catch {}

    let portalName = 'Recruitment Portal';
    let companyName: string | undefined = undefined;

    if (host.includes('myworkdayjobs.com') || host.includes('workday.com')) {
      const companyPart = host.split('.')[0] || 'Workday';
      companyName = companyPart.charAt(0).toUpperCase() + companyPart.slice(1);
      portalName = `${companyName} (Workday)`;
    } else if (host.includes('greenhouse.io')) {
      const segments = pathname.split('/').filter(Boolean);
      const companyPart = segments[0] || 'Greenhouse';
      companyName = companyPart.charAt(0).toUpperCase() + companyPart.slice(1);
      portalName = `${companyName} (Greenhouse)`;
    } else if (host.includes('lever.co')) {
      const segments = pathname.split('/').filter(Boolean);
      const companyPart = segments[0] || 'Lever';
      companyName = companyPart.charAt(0).toUpperCase() + companyPart.slice(1);
      portalName = `${companyName} (Lever)`;
    } else if (host.includes('ashbyhq.com')) {
      const segments = pathname.split('/').filter(Boolean);
      const companyPart = segments[0] || 'Ashby';
      companyName = companyPart.charAt(0).toUpperCase() + companyPart.slice(1);
      portalName = `${companyName} (Ashby)`;
    } else if (host.includes('taleo.net')) {
      const companyPart = host.split('.')[0] || 'Taleo';
      companyName = companyPart.charAt(0).toUpperCase() + companyPart.slice(1);
      portalName = `${companyName} (Taleo)`;
    } else if (host.includes('bamboohr.com')) {
      const companyPart = host.split('.')[0] || 'BambooHR';
      companyName = companyPart.charAt(0).toUpperCase() + companyPart.slice(1);
      portalName = `${companyName} (BambooHR)`;
    } else if (host.includes('smartrecruiters.com')) {
      const segments = pathname.split('/').filter(Boolean);
      const companyPart = segments[0] || 'SmartRecruiters';
      companyName = companyPart.charAt(0).toUpperCase() + companyPart.slice(1);
      portalName = `${companyName} (SmartRecruiters)`;
    } else if (host.includes('icims.com')) {
      const companyPart = host.split('.')[0] || 'iCIMS';
      companyName = companyPart.charAt(0).toUpperCase() + companyPart.slice(1);
      portalName = `${companyName} (iCIMS)`;
    } else if (host.includes('turbohire.co')) {
      const companyPart = host.split('.')[0] || 'TurboHire';
      companyName = companyPart === 'turbohire' ? 'TurboHire' : companyPart.charAt(0).toUpperCase() + companyPart.slice(1);
      portalName = companyPart === 'turbohire' ? 'TurboHire' : `${companyName} (TurboHire)`;
    } else if (host) {
      const firstSubdomain = host.split('.')[0] || 'Recruitment';
      portalName = firstSubdomain.charAt(0).toUpperCase() + firstSubdomain.slice(1);
      companyName = portalName;
    }

    return {
      portalName,
      companyName,
      jobTitle,
      jobId,
    };
  }

  async restoreAnswers(answers: Record<string, SavedFieldAnswer>, root: Document | HTMLElement = document): Promise<number> {
    return restoreCurrentPage(answers, root);
  }
}
