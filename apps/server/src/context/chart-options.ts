// The options of each chart provider, from the person's settings and the chart-data pack in use (ADR-0054).
import {
  type ChartSettingsInput,
  chartLanguageChoice,
  type ProviderOptions,
} from '@seshatlas/core';
import type { AppContext } from '../context.js';
import type { SettingsDoc } from '../settings/store.js';
import { chartPack, packOptions } from './chart-packs.js';
import type { ChartId } from './charts.js';

/** What the charts read from the owner's settings (the mirror importer passes the document it is about to write). */
export type ChartSource = Pick<SettingsDoc, 'tz' | 'late_zi_next_day' | 'ui_locale'> & {
  charts?: ChartSettingsInput | undefined;
  /** The person's chart-data packs (`active.ziwei`, `.bazi`, `.western-astrology`). */
  method_packs?: SettingsDoc['method_packs'];
};

const traditional = (locale: string) => /^zh[-_](TW|HK|MO|Hant)\b/i.test(locale);

/** The keys the person set (not null, not absent); only these are passed on, so a school's conventions decide the rest. */
const defined = <T extends object>(o: T | undefined) =>
  Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== null)) as {
    [K in keyof T]?: Exclude<T[K], null | undefined>;
  };

/**
 * The options of ONE provider (ADR-0054; before, one bag went to all three). Each gets its own settings group and the
 * files of its own chart-data pack; ziwei and bazi get a school only together with a pack that can hold it. Only keys
 * the person set are passed (an explicit value beats the school's convention, ADR-0052). The chart language
 * (`charts.language`, ADR-0058; before it `ziwei.language`) `auto` follows the interface or bundle language: Traditional
 * names for a Traditional locale, else zh-CN (iztro's English names are a free translation, ADR-0046). The 晚子时 rule is the app setting `late_zi_next_day`: always passed to 紫微, and to
 * 八字 when it is on or when `bazi.late_zi_next_day` says otherwise.
 */
export function chartOptionsFor(
  app: AppContext,
  id: ChartId,
  s: ChartSource,
  language: string = s.ui_locale,
): ProviderOptions {
  const pack = chartPack(app, s.method_packs?.active, id);
  const files = packOptions(pack);
  switch (id) {
    case 'ziwei': {
      const { school, language: _legacy, ...rest } = defined(s.charts?.ziwei);
      const lang = chartLanguageChoice(s.charts);
      return {
        late_zi_next_day: s.late_zi_next_day,
        ...rest,
        language: lang === 'auto' ? (traditional(language) ? 'zh-TW' : 'zh-CN') : lang,
        ...files,
        ...(school && files.chart_data ? { school } : {}),
      };
    }
    case 'bazi': {
      const { school, late_zi_next_day, ...rest } = defined(s.charts?.bazi);
      const zi = late_zi_next_day ?? (s.late_zi_next_day ? true : undefined);
      const other = defined(s.charts?.ziwei).gender_other_as;
      return {
        ...(zi === undefined ? {} : { late_zi_next_day: zi }),
        ...(other ? { gender_other_as: other } : {}),
        ...rest,
        ...files,
        ...(school && files.chart_data ? { school } : {}),
      };
    }
    case 'western-astrology': {
      // `rest` also carries the block keys (`lots`, `lot_set`, `sect_rule`, `patterns`, `parallels`, `fixed_stars`, `star_set`, SPEC 12.4): `defined` drops
      // what the person has not set, so with none set the provider gets, and keys, exactly what it did before the blocks.
      const { orbs, extra_bodies, ...rest } = defined(s.charts?.western);
      const overrides = defined(orbs);
      return {
        ...rest,
        ...(extra_bodies?.length ? { extra_bodies } : {}),
        ...(Object.keys(overrides).length ? { orbs: overrides } : {}),
        ...files,
      };
    }
    case 'mesoamerican': {
      // `enabled` is the switch (SPEC §5.13) and `glyph_set` the picture set of the web's day signs: display options, not provider
      // options, so neither reaches the provider, its payload or its cache key.
      const { enabled: _on, glyph_set: _glyphs, school, ...rest } = defined(s.charts?.mesoamerican);
      return { ...rest, ...files, ...(school && files.chart_data ? { school } : {}) };
    }
    case 'hebrew': {
      // `enabled` is the switch (SPEC §5.13), not a provider option. `day_begins` and `angel_dating` are the person's own
      // keys; a school's conventions decide the rest. `withhold_place` is never a setting: an egress adds it (chartsAsOf).
      const { enabled: _on, school, ...rest } = defined(s.charts?.hebrew);
      return { ...rest, ...files, ...(school && files.chart_data ? { school } : {}) };
    }
    case 'human-design': {
      // `enabled` is the switch (SPEC §5.13), not a provider option. `node` is the person's own key; the school decides the
      // rest. The chart reads no place, so no `withhold_place` exists for it.
      const { enabled: _on, school, ...rest } = defined(s.charts?.human_design);
      return { ...rest, ...files, ...(school && files.chart_data ? { school } : {}) };
    }
    case 'vedic': {
      // `enabled` is the switch (SPEC §5.13), not a provider option. The eight other keys are the person's own (`dasha_system` and
      // `year_length` are ids of the pack's tables); a school's conventions decide the rest. `withhold_place` is never a setting: an
      // egress adds it (chartsAsOf). The as-of instant of the `running` dasha chain is the run's (`when.at`), not an option.
      const { enabled: _on, school, ...rest } = defined(s.charts?.vedic);
      return { ...rest, ...files, ...(school && files.chart_data ? { school } : {}) };
    }
    case 'feng-shui': {
      // `enabled` is the switch (SPEC §5.13), not a provider option. `year_boundary`, `target` (no default) and `school` are the person's
      // own keys. The gender of the Kua is read the way 八字 reads it: `gender_other_as` is the shared setting of the ziwei group.
      const { enabled: _on, school, ...rest } = defined(s.charts?.feng_shui);
      const other = defined(s.charts?.ziwei).gender_other_as;
      return {
        ...(other ? { gender_other_as: other } : {}),
        ...rest,
        ...files,
        ...(school && files.chart_data ? { school } : {}),
      };
    }
    case 'numerology': {
      // `enabled` is the switch (SPEC §5.13), not a provider option. `master_numbers` (a set id of the pack), `y_rule` and `life_path_method`
      // are the person's own keys; a school's conventions decide the rest. The chart reads no place; the spelling is the entity's, not an option.
      const { enabled: _on, school, ...rest } = defined(s.charts?.numerology);
      return { ...rest, ...files, ...(school && files.chart_data ? { school } : {}) };
    }
    case 'gematria': {
      // `enabled` is the switch (SPEC §5.13), not a provider option. The only key is the school, whose ciphers decide the rest.
      const { enabled: _on, school } = defined(s.charts?.gematria);
      return { ...files, ...(school && files.chart_data ? { school } : {}) };
    }
    case 'kp': {
      // `enabled` is the switch (SPEC §5.13), not a provider option. `node` and `sub_sub` are built only from the keys the person set, so the
      // provider's defaults (`true`, on) decide the rest and a payload keys the same as before; the ayanamsa and the house system are fixed (§12.17).
      // `withhold_place` is never a setting: an egress adds it (chartsAsOf).
      const { enabled: _on, school, node, sub_sub } = defined(s.charts?.kp);
      return {
        ...(node === undefined ? {} : { node }),
        ...(sub_sub === undefined ? {} : { sub_sub }),
        ...files,
        ...(school && files.chart_data ? { school } : {}),
      };
    }
    default: {
      const never: never = id;
      throw new RangeError(`No chart options for ${String(never)}`);
    }
  }
}

/**
 * The western options of a sky that has no natal chart (a reading's sky, `get_astro_context`, the learn sky window): the blocks read the
 * birth, so their keys stay out. Toggling a block then never makes a stored sky stale, and a lot set or star set that a pack no longer holds
 * cannot fail a path that has no use for it.
 */
export function skyOptions(o: ProviderOptions): ProviderOptions {
  const {
    lots: _l,
    lot_set: _s,
    sect_rule: _r,
    patterns: _p,
    parallels: _q,
    fixed_stars: _f,
    star_set: _t,
    ...rest
  } = o;
  return rest;
}

/**
 * The options of the Western timing view (SPEC §12.11): the Western chart's own options and pack data, without the three extra blocks
 * (the view ignores them), then the three timing options the person set. Only keys the person set are passed, so the pack's default row
 * decides the others. `enabled` is the switch, not an option.
 */
export function timingOptionsFor(app: AppContext, s: ChartSource): ProviderOptions {
  const { enabled: _on, ...timing } = defined(s.charts?.western_timing);
  return { ...skyOptions(chartOptionsFor(app, 'western-astrology', s)), ...timing };
}
