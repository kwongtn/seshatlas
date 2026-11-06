// The theme is read when the module loads. Where the browser blocks site data (Chrome with "block all cookies") even
// `typeof localStorage` throws a SecurityError; the whole app used to stay blank (review P6). Now it opens in `auto`.
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('the theme module', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'localStorage');
  afterEach(() => {
    if (original) Object.defineProperty(window, 'localStorage', original);
    vi.resetModules();
  });

  it('loads and says auto when reading localStorage throws', async () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError');
      },
    });
    vi.resetModules();
    const { theme } = await import('./theme.svelte.js');
    expect(theme.choice).toBe('auto');
  });

  it('keeps the stored choice when storage works', async () => {
    window.localStorage.setItem('seshatlas:theme', JSON.stringify('dark'));
    vi.resetModules();
    const { theme } = await import('./theme.svelte.js');
    expect(theme.choice).toBe('dark');
    window.localStorage.clear();
  });
});
