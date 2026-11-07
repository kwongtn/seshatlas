// The `help` area (ADR-0078) is fetched only when Beginner mode needs it, for Traditional Chinese readers too: choosing
// zh-TW loads the generated zh-TW files of the other areas, but not this one.
import { afterAll, describe, expect, it, vi } from 'vitest';

const fresh = async () => {
  vi.resetModules();
  const [catalogs, index] = await Promise.all([
    import('./catalogs.js'),
    import('./index.svelte.js'),
  ]);
  return { ...catalogs, ...index };
};
const has = (c: Record<string, unknown>) => Object.keys(c).some((k) => k.startsWith('help.'));

afterAll(() => vi.resetModules());

describe('the help area and zh-TW', () => {
  it('is not loaded by the Traditional locale, and arrives (Taiwan wording) with the area', async () => {
    const { catalogs, setUiLocale, loadArea, t } = await fresh();
    await setUiLocale('zh-TW');
    expect(has(catalogs['zh-TW']), 'zh-TW without Beginner mode').toBe(false);
    expect(has(catalogs.en)).toBe(false);
    await loadArea('help');
    expect(has(catalogs['zh-TW'])).toBe(true);
    expect(t('help.app.bundle.term')).toBe('匯出內容');
  });

  it('is added for zh-TW when the area was already loaded and the Traditional locale is chosen later', async () => {
    const { catalogs, setUiLocale, loadArea, t } = await fresh();
    await loadArea('help');
    expect(has(catalogs['zh-TW']), 'a Simplified or English reader does not fetch zh-TW').toBe(
      false,
    );
    await setUiLocale('zh-TW');
    expect(has(catalogs['zh-TW'])).toBe(true);
    expect(t('help.app.pending.term')).toBe('待確認');
  });

  it('reads Traditional even before the generated file arrives, by converting zh-CN', async () => {
    const { catalogs, setUiLocale, tIn, loadArea } = await fresh();
    await setUiLocale('zh-TW');
    await loadArea('help');
    delete (catalogs['zh-TW'] as Record<string, string>)['help.app.redaction.term'];
    expect(tIn('zh-TW', 'help.app.redaction.term')).toBe('脫敏');
  });
});
