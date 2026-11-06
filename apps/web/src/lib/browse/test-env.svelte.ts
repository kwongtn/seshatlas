// Test environment for the browse screens (tests only): a stand-in for `$app/state` and
// `$app/navigation` with a reactive URL that `goto` changes, so screens that keep their state in the
// query string run as under the real router; and `<dialog>` methods jsdom lacks.
import { vi } from 'vitest';

const state = $state({ url: new URL('http://localhost/'), params: {} as Record<string, string> });

export const page = {
  get url() {
    return state.url;
  },
  get params() {
    return state.params;
  },
};

export const goto = vi.fn(async (href: string | URL, _opts?: unknown) => {
  state.url = new URL(href, state.url);
});

export function setUrl(href: string, params: Record<string, string> = {}) {
  state.url = new URL(href, 'http://localhost');
  state.params = params;
  goto.mockClear();
}

/** The last URL `goto` was called with, as path + query. */
export function lastGoto(): string {
  const href = goto.mock.calls.at(-1)?.[0];
  return href === undefined ? '' : String(href);
}

if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}
