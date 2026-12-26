import { BaseAdapter } from './BaseAdapter';
import { JioCareersAdapter } from './JioCareersAdapter';
import { GoogleFormsAdapter } from './GoogleFormsAdapter';
import { MicrosoftFormsAdapter } from './MicrosoftFormsAdapter';
import { GenericFormAdapter } from './GenericFormAdapter';

export class AdapterFactory {
  private static jioAdapter = new JioCareersAdapter();
  private static googleAdapter = new GoogleFormsAdapter();
  private static msFormsAdapter = new MicrosoftFormsAdapter();
  private static genericAdapter = new GenericFormAdapter();

  /**
   * Returns the most appropriate adapter for the given URL
   */
  static getAdapter(url: string = window.location.href): BaseAdapter {
    if (this.googleAdapter.matches(url)) {
      return this.googleAdapter;
    }
    if (this.msFormsAdapter.matches(url)) {
      return this.msFormsAdapter;
    }
    if (this.jioAdapter.matches(url)) {
      return this.jioAdapter;
    }
    return this.genericAdapter;
  }
}
