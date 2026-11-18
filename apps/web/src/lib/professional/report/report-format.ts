// How the frozen report and the builder write an amount: the currency as the interface language writes it, or the bare number when the
// code is not one the browser knows. Nothing is converted or rounded beyond the two decimals the server already holds.
import { i18n } from '../../i18n/index.svelte.js';

export function formatFee(amount: number, currency: string | null): string {
  if (currency) {
    try {
      return new Intl.NumberFormat(i18n.locale, { style: 'currency', currency }).format(amount);
    } catch {
      return `${amount} ${currency}`;
    }
  }
  return new Intl.NumberFormat(i18n.locale, { maximumFractionDigits: 2 }).format(amount);
}
