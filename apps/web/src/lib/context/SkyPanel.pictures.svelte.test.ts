// "Calendar and sky" gains two screen-only pictures (MM.D): the moon phase ring in the moon block and the ring of the 24 solar terms in
// the lunar block. Each is one labelled image with a list twin that names the current phase (and the current and next term); neither
// has a Save, an export or a print view; no colour but the app's neutral tokens; a snapshot without the payload, a phase that is not
// one of the eight and a term that is not one of the 24 draw no ring. Payloads are core's real ones, read back here, never hard-coded
// (the phase and the terms are computed, not published values).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lunarFacts, moonFacts, solarTermEn } from '@seshatlas/core';
import { cleanup, render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { guide, guideList, scopeView, term } from '../../test/fixtures-guides.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { guides } from '../help/guides.svelte.js';
import { type MessageKey, setUiLocale, t } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import SkyPanel from './SkyPanel.svelte';
import { litPercent, type Snapshot } from './sky.js';

installPopover();

const AT = '2026-06-15T12:00:00+08:00';
const TZ = 'Asia/Kuala_Lumpur';
const input = { occurred_at: AT, tz: TZ };
const snap = (provider_id: string, payload: unknown): Snapshot => ({
  provider_id,
  provider_version: '1.0',
  input_hash: `sha256:${provider_id}`,
  as_of: AT,
  location: null,
  payload: payload as never,
  rendered_text: { en: `${provider_id} text`, 'zh-CN': `${provider_id} 文本` },
  created_at: AT,
});
const lunar = lunarFacts(input);
const moon = moonFacts(input);
const SKY = [snap('lunar', lunar), snap('moon', moon)];
const phase = (name: string) => t(`sky.phase.${name}` as MessageKey);
const moonList = () => screen.getByRole('list', { name: t('sky.ring.list') });
const termList = () => screen.getByRole('list', { name: t('sky.termRing.list') });

beforeEach(() => {
  settings.reset();
  guides.reset();
});
afterEach(async () => {
  cleanup();
  resetPopovers();
  await setUiLocale('en');
});

describe('the moon phase ring', () => {
  it('is one labelled image that says the phase, the lit percentage and the angle of the payload', () => {
    render(SkyPanel, { snapshots: SKY, tz: TZ });
    const fig = screen.getByRole('img', { name: /^The eight phases of the moon in a ring/ });
    const name = fig.getAttribute('aria-label') ?? '';
    expect(name).toContain(`Now: ${phase(moon.phase)}, ${litPercent(moon)}% of the disc lit`);
    expect(name).toContain(`phase angle ${Math.round(moon.phase_angle)} degrees`);
    // The lit percentage is in the middle of the ring; the eight arcs stand in order, the current one heavier.
    expect(fig.querySelector('text.pct')?.textContent).toBe(`${litPercent(moon)}% lit`);
    expect(fig.querySelectorAll('path.arc')).toHaveLength(8);
    expect(fig.querySelectorAll('path.arc.now')).toHaveLength(1);
    expect(fig.querySelectorAll('circle.marker')).toHaveLength(1);
  });

  it('has a list twin of the eight phases with the current one named, and the four dates in the block’s own list', () => {
    render(SkyPanel, { snapshots: SKY, tz: TZ });
    const items = within(moonList()).getAllByRole('listitem');
    expect(items).toHaveLength(8);
    const current = items.filter((li) => li.textContent?.endsWith(' · current'));
    expect(current.map((li) => li.textContent)).toEqual([`${phase(moon.phase)} · current`]);
    // Previous and next new and full moon are all held in the payload: names and dates, in the list under the ring.
    for (const key of ['sky.prevNew', 'sky.prevFull', 'sky.nextFull', 'sky.nextNew'] as const)
      expect(screen.getByText(t(key), { selector: 'dt' })).toBeInTheDocument();
  });

  it('draws nothing new without a moon payload, and none for a phase that is not one of the eight', () => {
    render(SkyPanel, { snapshots: [SKY[0] as Snapshot], tz: TZ });
    expect(screen.queryByRole('img', { name: /eight phases/ })).toBeNull();
    expect(screen.queryByRole('list', { name: t('sky.ring.list') })).toBeNull();
    cleanup();
    render(SkyPanel, { snapshots: [snap('moon', { ...moon, phase: 'blue_moon' })], tz: TZ });
    expect(screen.queryByRole('img', { name: /eight phases/ })).toBeNull();
  });

  it('is in 简体中文 and in 繁體中文, and has no accessibility violation in all three', async () => {
    render(SkyPanel, { snapshots: SKY, tz: TZ });
    expect(await axeViolations()).toEqual([]);
    for (const locale of ['zh-CN', 'zh-TW'] as const) {
      await setUiLocale(locale);
      const label = screen
        .getByRole('img', { name: /^八[个個]月相排成一圈/ })
        .getAttribute('aria-label');
      expect(label).toContain(`${phase(moon.phase)}，月面亮度 ${litPercent(moon)}%`);
      expect(within(moonList()).getAllByRole('listitem')).toHaveLength(8);
      expect(
        within(moonList()).getByText(`${phase(moon.phase)} · ${t('sky.ring.current')}`),
      ).toBeInTheDocument();
      expect(await axeViolations()).toEqual([]);
    }
    expect(phase('full')).toBe('滿月');
  });
});

describe('the 24 solar terms ring', () => {
  const c = lunar.solar_term.current.name;
  const n = lunar.solar_term.next.name;

  it('is one labelled image that names the current and the next term, current on a filled disc and next on an outline', () => {
    render(SkyPanel, { snapshots: SKY, tz: TZ });
    const fig = screen.getByRole('img', { name: /^The 24 solar terms in a ring/ });
    expect(fig.getAttribute('aria-label')).toContain(
      `Current: ${c} (${solarTermEn(c)}). Next: ${n} (${solarTermEn(n)}).`,
    );
    expect(fig.querySelectorAll('text.name')).toHaveLength(24);
    expect(
      Array.from(fig.querySelectorAll('circle.disc.current ~ text.name.current')).map(
        (x) => x.textContent,
      ),
    ).toContain(c);
    expect(fig.querySelectorAll('circle.disc.current')).toHaveLength(1);
    expect(fig.querySelectorAll('circle.disc.next')).toHaveLength(1);
    expect(fig.querySelector('text.name.next')?.textContent).toBe(n);
    // In the middle, in words: the current term, its gloss, and the next.
    expect(fig.querySelector('text.now')?.textContent).toBe(c);
    expect(fig.textContent).toContain(`next ${n}`);
  });

  it('has a list twin of the 24 with the current and the next named, and the ganzhi as a line of words beside it', () => {
    const { container } = render(SkyPanel, { snapshots: SKY, tz: TZ });
    const items = within(termList()).getAllByRole('listitem');
    expect(items).toHaveLength(24);
    expect(
      items.filter((li) => li.textContent?.endsWith(' · current')).map((li) => li.textContent),
    ).toEqual([`${c} (${solarTermEn(c)}) · current`]);
    expect(
      items.filter((li) => li.textContent?.endsWith(' · next')).map((li) => li.textContent),
    ).toEqual([`${n} (${solarTermEn(n)}) · next`]);
    // The ganzhi line repeats the block's own row, so it is hidden from assistive technology; its four words are the payload's.
    const gz = container.querySelector('ul.gz');
    expect(gz).toHaveAttribute('aria-hidden', 'true');
    const g = lunar.ganzhi;
    expect(
      Array.from(gz?.querySelectorAll('li') ?? []).map((li) => li.textContent?.split(' ').pop()),
    ).toEqual([g.year, g.month, g.day, g.hour]);
    expect(screen.getByText(`${g.year}年 ${g.month}月 ${g.day}日 ${g.hour}时`)).toBeInTheDocument();
  });

  it('draws no ring and says so, calmly, for a term that is not one of the 24; the block’s own list stays', () => {
    const odd = {
      ...lunar,
      solar_term: { ...lunar.solar_term, current: { ...lunar.solar_term.current, name: '新节气' } },
    };
    render(SkyPanel, { snapshots: [snap('lunar', odd), SKY[1] as Snapshot], tz: TZ });
    expect(screen.queryByRole('img', { name: /solar terms in a ring/ })).toBeNull();
    expect(screen.queryByRole('list', { name: t('sky.termRing.list') })).toBeNull();
    expect(screen.getByText(t('sky.termRing.unknown'))).toBeInTheDocument();
    expect(screen.getByText('新节气')).toBeInTheDocument();
    // The moon ring is not touched by it.
    expect(screen.getByRole('img', { name: /eight phases/ })).toBeInTheDocument();
  });

  it('is in 简体中文 and 繁體中文 with the term words converted, a branch 丑 kept, no gloss, and lang on the characters', async () => {
    const ugly = {
      ...lunar,
      ganzhi: { ...lunar.ganzhi, year: '乙丑', month: '己丑' },
      shichen: { index: 1, branch: '丑' },
    };
    const { container } = render(SkyPanel, {
      snapshots: [snap('lunar', ugly), SKY[1] as Snapshot],
      tz: TZ,
    });
    expect(await axeViolations()).toEqual([]);
    await setUiLocale('zh-CN');
    expect(termList().textContent).not.toContain(solarTermEn(c) as string);
    expect(container.querySelector('svg text.name')).toHaveAttribute('lang', 'zh-CN');
    expect(await axeViolations()).toEqual([]);
    await setUiLocale('zh-TW');
    expect(container.querySelector('svg text.name')).toHaveAttribute('lang', 'zh-TW');
    expect(container.querySelector('ul.gz')?.textContent).toContain('己丑');
    expect(container.querySelector('ul.gz')?.textContent).not.toContain('醜');
    // The block's own rows (the year line, the ganzhi row and the double hour) keep the branch 丑 too: the converter reads it as 醜.
    expect(container.textContent).toContain('乙丑年');
    expect(container.textContent).toContain('己丑月');
    expect(container.textContent).toContain('丑時');
    expect(container.textContent).not.toContain('醜');
    expect(await axeViolations()).toEqual([]);
  });
});

describe('what the pictures are not', () => {
  it('have no Save, export or print control: the panel keeps its one Recompute button', () => {
    render(SkyPanel, { snapshots: SKY, tz: TZ, onrecompute: async () => {} });
    expect(screen.getAllByRole('button').map((b) => b.textContent?.trim())).toEqual(['Recompute']);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('take no focus: nothing inside either picture is in the tab order', () => {
    const { container } = render(SkyPanel, { snapshots: SKY, tz: TZ });
    for (const fig of container.querySelectorAll('svg[role="img"]'))
      expect(fig.querySelectorAll('a, button, [tabindex], input, select, textarea')).toHaveLength(
        0,
      );
  });

  it('use no colour of their own: no hex, rgb or hsl colour, and only the ink, line and paper tokens', () => {
    for (const file of ['MoonRing.svelte', 'SolarTermStrip.svelte']) {
      const src = readFileSync(join(import.meta.dirname, file), 'utf8');
      expect(src, file).not.toMatch(
        /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(|--c-(accent|danger|success|warning|wood|fire|earth|metal|water|ghost)/,
      );
      for (const m of src.matchAll(/var\((--c-[a-z-]+)\)/g))
        expect(['--c-ink', '--c-ink-muted', '--c-line-strong', '--c-paper']).toContain(m[1]);
    }
  });
});

describe('Beginner mode', () => {
  const TERMS = scopeView('bazi', {
    'bazi-concept:节气': term(
      'Jieqi (24 solar terms)',
      'The 24 points of the year at multiples of 15 degrees.',
      {
        from: {
          guide: 'bazi-glossary',
          version: '1.0.0',
          name: 'Bazi glossary',
          builtin: true,
          locale: 'en',
        },
      },
    ),
  });
  const LIST = guideList([
    guide({
      id: 'bazi-glossary',
      ref: 'bazi-glossary@1.0.0',
      name: 'Bazi glossary',
      scope: 'bazi',
      namespaces: ['bazi-concept'],
    }),
  ]);

  it('draws no (i) with the mode off, and with it on gives the solar term ring the existing 节气 term of the 八字 guide', async () => {
    installFakeApi({
      'GET /api/settings': () => fx.settings({ beginner_mode: false }),
      'GET /api/guides': () => LIST,
      'GET /api/guides/scopes/:scope': () => TERMS,
    });
    await settings.load(true);
    const { container, unmount } = render(SkyPanel, { snapshots: SKY, tz: TZ });
    await new Promise((r) => setTimeout(r, 30));
    expect(container.querySelector('[data-hint]')).toBeNull();
    unmount();
    guides.reset();
    installFakeApi({
      'GET /api/settings': () => fx.settings({ beginner_mode: true }),
      'GET /api/guides': () => LIST,
      'GET /api/guides/scopes/:scope': () => TERMS,
    });
    await settings.load(true);
    const view = render(SkyPanel, { snapshots: SKY, tz: TZ });
    const button = await screen.findByRole('button', { name: 'About Jieqi (24 solar terms)' });
    expect(button).toHaveAttribute('data-hint', 'bazi-concept:节气');
    expect(view.container.querySelectorAll('[data-hint]')).toHaveLength(1); // the octants have no term in any guide: no (i) on the moon ring
    await userEvent.setup({ delay: null }).click(button);
    expect(document.getElementById(button.getAttribute('aria-controls') ?? '')).toHaveTextContent(
      'The 24 points of the year',
    );
  });
});
