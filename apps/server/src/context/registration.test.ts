// MM.0 registration guard (server): a chart id added to CHART_PROVIDER_IDS and forgotten in one of the places below
// fails here (and most of them fail the type check first), instead of rendering as western.
import { ChartReason, getProvider, providerFooter, setEphemerisBackend } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { BUNDLE_CHART_IDS } from '../llm/bundle.js';
import { type TestServer, testServer } from '../test/harness.js';
import { type ChartSource, chartOptionsFor } from './chart-options.js';
import {
  CHART_IDS,
  CHART_VARIABLES,
  type ChartEntry,
  type ChartPeriod,
  type ChartSubject,
  chartsAsOf,
  chartText,
  chartVariables,
  isChartVariable,
  noonOf,
  REASON,
  VARIABLE_GROUP,
} from './charts.js';

const TZ = 'Asia/Kuala_Lumpur';
// Every system is switched on here: the guard is about registration, and an off system is not computed (SPEC §5.13).
const SOURCE: ChartSource = {
  tz: TZ,
  late_zi_next_day: false,
  ui_locale: 'en',
  charts: {
    mesoamerican: { enabled: true },
    hebrew: { enabled: true },
    human_design: { enabled: true },
    vedic: { enabled: true },
    feng_shui: { enabled: true },
    numerology: { enabled: true },
    gematria: { enabled: true },
    kp: { enabled: true },
  },
};
const SUBJECT: ChartSubject = {
  birth: { datetime: '2000-08-16T04:00:00+08:00', tz: TZ, time_known: 'exact' },
  gender: 'female',
  type: 'person',
  property: null,
  // the typed spellings of numerology (Latin) and gematria (Hebrew): without them neither has a payload to guard
  spellings: { latin: 'Tobias Hale', hebrew: 'שלום' },
};
const WHEN = { at: noonOf('2026-11-24', TZ), tz: TZ };
const PERIODS: readonly ChartPeriod[] = ['decadal', 'yearly', 'monthly', 'daily'];

let s: TestServer;
let entries: ChartEntry[];
beforeAll(async () => {
  // Human Design and Vedic need the Swiss backend (the lunar nodes, the sidereal zodiac): on the astronomy-engine fallback it is a typed state, no payload.
  setEphemerisBackend(
    await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] }),
  );
  s = await testServer();
  entries = await chartsAsOf(s.ctx, SOURCE, SUBJECT, WHEN);
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});

describe('every chart id is registered on the server', () => {
  it.each(CHART_IDS)(
    '%s: text ends with the provider footer, options exist, bundle carries it',
    (id) => {
      const provider = getProvider(id);
      const payload = entries.find((e) => e.state.provider_id === id)?.snapshot?.payload;
      expect(provider, 'registered provider').toBeDefined();
      expect(payload, 'a computed payload').toBeDefined();
      if (!provider) return;
      for (const periods of [[], PERIODS])
        expect(chartText(id, payload, 'en', periods).endsWith(providerFooter(provider))).toBe(true);
      expect(chartOptionsFor(s.ctx, id, SOURCE)).toBeTypeOf('object');
      expect(BUNDLE_CHART_IDS).toContain(id);
    },
  );

  it('every id has a prompt-variable group whose variables are resolved', async () => {
    const { values } = await chartVariables(s.ctx, SOURCE, SUBJECT, WHEN, 'en');
    for (const id of CHART_IDS) {
      const group = VARIABLE_GROUP[id];
      const provider = getProvider(id);
      expect(CHART_VARIABLES[group], id).toBeDefined();
      const footer = (values[group] as { footer?: string } | undefined)?.footer;
      expect(footer, id).toBe(provider ? providerFooter(provider) : undefined);
      for (const k of CHART_VARIABLES[group])
        expect(isChartVariable(`${group}.${k}`), `${group}.${k}`).toBe(k !== 'footer');
    }
    expect(new Set(CHART_IDS.map((id) => VARIABLE_GROUP[id])).size).toBe(CHART_IDS.length);
  });

  it('every error code has a reason the page knows', () => {
    for (const reason of Object.values(REASON)) expect(ChartReason.options).toContain(reason);
  });
});
