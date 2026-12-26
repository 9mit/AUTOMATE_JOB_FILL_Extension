import type { DetectedField, SavedFieldAnswer } from '../../types';

export abstract class BaseAdapter {
  abstract readonly name: string;

  /**
   * Check if this adapter is suitable for the current URL
   */
  abstract matches(url: string): boolean;

  /**
   * Detect fields in the current page DOM
   */
  abstract detectFields(root?: Document | HTMLElement): DetectedField[];

  /**
   * Detect whether the page indicates a session expiration / timeout
   */
  abstract isSessionExpired(doc?: Document): boolean;

  /**
   * Detect whether the page indicates the application was successfully submitted
   */
  isSubmitted?(doc?: Document): boolean;

  /**
   * Extract job metadata from the current page (e.g. Job Title, Job ID)
   */
  abstract getPortalInfo(doc?: Document): {
    portalName: string;
    companyName?: string;
    jobTitle: string;
    jobId?: string;
  };

  /**
   * Restores previously saved answers into the current form fields
   * Returns count of restored fields
   */
  abstract restoreAnswers(
    answers: Record<string, SavedFieldAnswer>,
    root?: Document | HTMLElement
  ): Promise<number>;
}
