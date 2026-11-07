// The print view (ChartPrint) is a page for paper: no (i), no legend, no guide request (ADR-0083). It says so by context, so the
// pictures below it need no `print` prop of their own (the 八字 pictures have none).
import { getContext, setContext } from 'svelte';

/** The context key; exported for the tests, which mount a picture inside the print view. */
export const PRINT_VIEW = Symbol('seshatlas.chart-print-view');

/** Called once by the print view for everything below it. */
export function markPrintView(): void {
  setContext(PRINT_VIEW, true);
}

/** Is this picture drawn inside the print view? */
export const inPrintView = (): boolean => getContext<boolean>(PRINT_VIEW) === true;
