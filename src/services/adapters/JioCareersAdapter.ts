import { restoreCurrentPage } from '../autofill/restoreCurrentPage';
import { BaseAdapter } from './BaseAdapter';
import type { DetectedField, SavedFieldAnswer } from '../../types';
import { detectFormFields } from '../autofill/fieldDetector';

export class JioCareersAdapter extends BaseAdapter {
  readonly name = 'Jio Careers Adapter';

  matches(url: string): boolean {
    const lower = url.toLowerCase();
    return lower.includes('careers.jio.com') || lower.includes('jio.com') || lower.includes('mock-jio-careers');
  }

  detectFields(root: Document | HTMLElement = document): DetectedField[] {
    // Detect standard fields first
    const fields = detectFormFields(root);

    // Apply Jio Careers specific label overrides if ASP.NET table layout obscured labels
    fields.forEach(field => {
      // If label is missing or generic, check ASP.NET control ID hints
      if (!field.label || field.label === 'Unlabeled Field') {
        const id = field.id || field.name;
        if (/txtCandidateName|txtFullName/i.test(id)) field.label = 'Candidate Full Name';
        else if (/txtEmail|txtEmailId/i.test(id)) field.label = 'Email Address';
        else if (/txtMobile|txtContact/i.test(id)) field.label = 'Mobile Number';
        else if (/ddlQualification|ddlHighestQual/i.test(id)) field.label = 'Highest Qualification';
        else if (/txtCollege|txtInstitute/i.test(id)) field.label = 'College / Institute Name';
        else if (/ddlBranch|txtSpecialization/i.test(id)) field.label = 'Specialization / Branch';
        else if (/txtPassYear|txtGradYear/i.test(id)) field.label = 'Year of Passing';
        else if (/txtCgpa|txtPercentage/i.test(id)) field.label = 'CGPA / Percentage';
        else if (/txtTotalExp|txtExpYears/i.test(id)) field.label = 'Total Experience';
        else if (/txtCurrentCompany|txtEmployer/i.test(id)) field.label = 'Current Employer';
        else if (/txtCurrentDesignation|txtRole/i.test(id)) field.label = 'Designation';
        else if (/txtNoticePeriod|txtNotice/i.test(id)) field.label = 'Notice Period';
        else if (/txtCurrentCtc/i.test(id)) field.label = 'Current CTC';
        else if (/txtExpectedCtc/i.test(id)) field.label = 'Expected CTC';
      }
    });

    return fields;
  }

  isSessionExpired(doc: Document = document): boolean {
    const url = window.location.href;
    const text = doc.body?.textContent?.toLowerCase() || '';
    const title = doc.title?.toLowerCase() || '';

    // 1. Primary known Jio timeout/error redirect URL
    // e.g. https://careers.jio.com/error.aspx?aspxerrorpath=/frmCandidate.aspx
    if (url.includes('error.aspx') && (url.includes('aspxerrorpath') || url.includes('frmcandidate'))) {
      return true;
    }

    // 2. Redirect to login with ReturnUrl pointing to candidate application page
    if (url.includes('login.aspx') && url.includes('returnurl')) {
      return true;
    }

    // 3. Known ASP.NET error signatures and timeout messages
    if (
      text.includes('session expired') ||
      text.includes('session has timed out') ||
      text.includes('your session has expired') ||
      text.includes('server error in \'/\' application') ||
      title.includes('error') ||
      title.includes('session expired')
    ) {
      // Confirm it is an error page rather than a regular form containing the word 'error'
      const hasInputs = doc.querySelectorAll('input:not([type="hidden"]), select, textarea').length;
      if (hasInputs < 3) {
        return true;
      }
    }

    return false;
  }

  isSubmitted(doc: Document = document): boolean {
    const text = doc.body?.textContent?.toLowerCase() || '';
    const url = window.location.href.toLowerCase();
    if (
      text.includes('application submitted successfully') ||
      text.includes('application has been submitted') ||
      text.includes('thank you for applying to reliance jio') ||
      url.includes('frmacknowledgement.aspx') ||
      url.includes('acknowledgement.aspx')
    ) {
      return true;
    }
    return false;
  }

  getPortalInfo(doc: Document = document): { portalName: string; companyName?: string; jobTitle: string; jobId?: string } {
    let jobTitle = 'Jio Careers Application';
    let jobId: string | undefined = undefined;

    // Check for Job Title in Jio Careers DOM
    const titleEl = doc.querySelector('#lblJobTitle, .job_title, h2, h1');
    if (titleEl && titleEl.textContent?.trim()) {
      jobTitle = titleEl.textContent.trim();
    }

    // Check for Job ID / Requirement ID
    const jobIdEl = doc.querySelector('#lblJobId, #lblReqId, [id*="JobId"], [id*="ReqId"]');
    if (jobIdEl && jobIdEl.textContent?.trim()) {
      jobId = jobIdEl.textContent.trim();
    } else {
      // Check URL query parameters
      const params = new URLSearchParams(window.location.search);
      const reqId = params.get('reqid') || params.get('jobid') || params.get('id');
      if (reqId) jobId = reqId;
    }

    return {
      portalName: 'Jio Careers',
      companyName: 'Reliance Jio',
      jobTitle,
      jobId,
    };
  }

  /**
   * Safe restoration into a fresh authenticated Jio Careers page.
   * NEVER injects old __VIEWSTATE or __EVENTVALIDATION.
   * Populates candidate field values directly into the freshly loaded DOM.
   */
  async restoreAnswers(answers: Record<string, SavedFieldAnswer>, root: Document | HTMLElement = document): Promise<number> {
    return restoreCurrentPage(answers, root);
  }
}
