// Settings (SPEC §5.13, §8.5 saved filters, §10.1 token budget, §10.5 redaction defaults, §12.2).
// MCP clients and their scopes join in M4.
import { z } from 'zod';
import { isPackKind, type PackKindId } from '../chartviz/kinds.js';
import { GLYPH_SET_SETTING_RE } from '../glyphs/glyph-set.js';
import { CARD_LANGUAGE_AUTO, DEFAULT_LOCALE_CHAIN } from '../i18n/i18n.js';
import { AYANAMSAS, HOUSE_SYSTEMS } from '../providers/ephemeris.js';
import { ComputePerson } from '../rectify/types.js';
import { IanaTz, Locale, PackId, TemplateId, Timestamp } from './common.js';
import { RedactionProfile } from './export.js';
import { ReadingFilter } from './filter.js';
import { IChingSettings } from './iching-settings.js';
import { ProfessionalSettings } from './professional.js';

/**
 * UI locales (content locales are any BCP 47 tag). `zh-TW` (Traditional, Taiwan usage) was added by the
 * owner's request after SPEC §14.5 listed it as "prepared" (ADR-0044); the SPEC itself is unchanged.
 */
export const UiLocale = z.enum(['en', 'zh-CN', 'zh-TW']);
export type UiLocale = z.infer<typeof UiLocale>;

export const SavedFilter = z.strictObject({
  name: z.string().trim().min(1).max(80),
  filter: ReadingFilter,
});

const unique = (xs: readonly string[]) => new Set(xs).size === xs.length;

/** The kind id of a diagram pack, `pack:<pack id>/<name>` (chartviz/kinds.ts; the same check as `ChartRef.view`). */
export const DiagramKindId = z.custom<PackKindId>(isPackKind, 'Invalid pack kind id');
/** The most diagram kinds a person can choose (one per picture a pack draws; far more than anybody installs). */
export const CHART_DIAGRAMS_MAX = 32;
/** The `chart_diagrams` group: the pack kinds a person chose to see (CP phase 3, ADR-0134 item 7). */
export const ChartDiagrams = z.strictObject({
  kinds: z
    .array(DiagramKindId)
    .max(CHART_DIAGRAMS_MAX)
    .refine(unique, 'A diagram kind is listed once'),
});

/**
 * Chart options (SPEC §12.4-12.6, ADR-0046/0047/0054). Every key is optional on write and resolved with its
 * default on read (`ChartSettings`); a change changes the providers' cache keys, so stored charts go stale.
 * `late_zi_next_day` (above) is passed to 紫微 and (when on) 八字 as well. `gender_other_as` serves both of them.
 * `null` clears a key: it is then not "explicit" and a chart-data school (ADR-0052) may decide it.
 * Only a key the person set is passed to the provider (an explicit value beats the school's convention).
 */
const orb = z.number().min(0).max(30);
/** `auto` follows the interface language; the others are the languages every chart provider renders. */
export const CHART_LANGUAGES = ['auto', 'zh-CN', 'zh-TW', 'en'] as const;
export type ChartLanguageChoice = (typeof CHART_LANGUAGES)[number];
/** A school, preset or body id of a chart-data pack (the pack's own ids: `[a-z][a-z0-9-]*`). */
const packChoice = z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/);
const clearable = <T extends z.ZodType>(t: T) => t.nullable().optional();
/** The year (`YYYY`) or the date (`YYYY-MM-DD`, a real one) of the Feng Shui annual stars: typed by the person, with no default. */
const fengShuiTarget = z
  .string()
  .regex(/^\d{4}(-\d{2}-\d{2})?$/)
  .refine(
    (v) => {
      const [y = 0, m = 1, d = 1] = v.split('-').map(Number);
      const t = new Date(0);
      t.setUTCFullYear(y, m - 1, d);
      return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
    },
    { message: 'target must be a year (YYYY) or a real date (YYYY-MM-DD)' },
  );
export const ChartSettingsInput = z.strictObject({
  /**
   * The language of the charts, apart from the interface (ADR-0058): the words of the chart (紫微 names, western labels,
   * 八字 terms and the chart's table headers and notes) and the default of the copy. `auto` follows the interface.
   */
  language: clearable(z.enum(CHART_LANGUAGES)),
  ziwei: z
    .strictObject({
      algorithm: clearable(z.enum(['default', 'zhongzhou'])),
      fix_leap: clearable(z.boolean()),
      true_solar_time: clearable(z.boolean()),
      year_divide: clearable(z.enum(['normal', 'exact'])),
      horoscope_divide: clearable(z.enum(['normal', 'exact'])),
      age_divide: clearable(z.enum(['normal', 'birthday'])),
      gender_other_as: z.enum(['female', 'male']).nullable().optional(),
      /** Legacy (ADR-0058): superseded by `charts.language`, and still honoured while that one is not set. */
      language: clearable(z.enum(CHART_LANGUAGES)),
      /** A school of the active ziwei pack (ADR-0052); null or absent = the pack's default school. */
      school: clearable(packChoice),
    })
    .optional(),
  bazi: z
    .strictObject({
      school: clearable(packChoice),
      /** 真太阳时 for the day and hour pillars (needs the birth longitude). */
      bazi_true_solar_time: clearable(z.boolean()),
      jie_boundary: clearable(z.enum(['exact', 'day'])),
      /** 起运 by 3 days = 1 year (`three_days`) or to the minute. */
      yun_method: clearable(z.enum(['three_days', 'minute'])),
      /** 晚子时 for 八字 only; null = follow the app setting `late_zi_next_day` when it is on, else the school. */
      late_zi_next_day: clearable(z.boolean()),
      show_nayin: clearable(z.boolean()),
      show_twelve_stages: clearable(z.boolean()),
    })
    .optional(),
  western: z
    .strictObject({
      house_system: clearable(z.enum(HOUSE_SYSTEMS)),
      zodiac: clearable(z.enum(['tropical', 'sidereal'])),
      /** Used only with `zodiac: sidereal`. */
      ayanamsa: clearable(z.enum(AYANAMSAS)),
      node: clearable(z.enum(['true', 'mean'])),
      lilith: clearable(z.enum(['none', 'mean', 'true'])),
      /** Body ids of the active pack's bodies.yaml (chiron, ceres, pallas, juno, vesta); they need Swiss data files. */
      extra_bodies: z.array(packChoice).max(16).nullable().optional(),
      /** An orb preset of the active pack (`modern`, `traditional`, `tight`); null = the pack's default preset. */
      orb_preset: clearable(packChoice),
      minor_aspects: clearable(z.boolean()),
      /**
       * The extra natal blocks (SPEC §12.4, MM.4b): off unless the person sets them, with no default, so a key that is not set is not passed
       * to the provider and the cache key of every chart stays what it was. `lot_set` and `sect_rule` are ids of the pack's `lots.yaml`;
       * `star_set` is an id of the pack's `fixed-stars.yaml` (`royal` or `behenian` in the built-in pack).
       */
      lots: clearable(z.boolean()),
      lot_set: clearable(packChoice),
      sect_rule: clearable(packChoice),
      patterns: clearable(z.boolean()),
      parallels: clearable(z.boolean()),
      fixed_stars: clearable(z.boolean()),
      star_set: clearable(packChoice),
      /** Orb overrides in degrees per aspect id of the pack, laid over the preset. A PATCH merges key by key; a null value removes one. */
      orbs: z.record(packChoice, orb.nullable()).optional(),
    })
    .optional(),
  /**
   * The Western timing view (SPEC §12.11, MM.4a): an on-demand view, not a chart, so the switch has no chart id (`enabledChartIds` does not
   * read it; `timingEnabled` does). The three options are rows of the active `western-astrology` pack; null = the pack's default row.
   */
  western_timing: z
    .strictObject({
      /** The switch (SPEC §5.13): off until true. While it is off the view is not computed or shown and its route answers as an unknown route. */
      enabled: clearable(z.boolean()),
      /** The arc of a solar arc: the progressed Sun's (`true`, the default) or the age times the Sun's mean daily motion (`naibod`). */
      solar_arc: clearable(z.enum(['true', 'naibod'])),
      /** A row id of the pack's `year-lengths.yaml` (the built-in pack: `tropical`, `julian`). */
      progression_year_length: clearable(packChoice),
      /** A rulership set id of the pack's `rulerships.yaml` (the built-in pack: `traditional`, `modern`). */
      profection_rulers: clearable(packChoice),
    })
    .optional(),
  /** Mesoamerican calendars (SPEC §12.9, MM.3a). */
  mesoamerican: z
    .strictObject({
      /** The switch (SPEC §5.13): off until true. While it is off nothing of the system is computed, shown, bundled, exported or sent over MCP. */
      enabled: clearable(z.boolean()),
      /** The `jdn` of a correlation row of the active pack (584283, 584285 and 584286 in the built-in pack); null = the school's. */
      correlation: clearable(z.number().int().min(300_000).max(1_000_000)),
      /** A row id of the pack's `aztec_alignments`; null = the school's. */
      aztec_alignment: clearable(packChoice),
      school: clearable(packChoice),
      /** Show the K'iche' name of a day sign beside the Maya name. */
      show_kiche: clearable(z.boolean()),
      /**
       * A DISPLAY option, not a provider option (the server strips it, as it strips `enabled`): the glyph set of the day signs.
       * Null or absent = the built-in set; `none` = no pictures; any other value = the id of a set in the data directory.
       */
      glyph_set: clearable(z.string().regex(GLYPH_SET_SETTING_RE)),
    })
    .optional(),
  /** The Hebrew date (SPEC §12.10, MM.3b). */
  hebrew: z
    .strictObject({
      /** The switch (SPEC §5.13): off until true. While it is off nothing of the system is computed, shown, bundled, exported or sent over MCP. */
      enabled: clearable(z.boolean()),
      /** Where the Hebrew day turns: civil midnight, or sunset at the birth place; null = the school's. */
      day_begins: clearable(z.enum(['midnight', 'sunset'])),
      /** `none` or the pack's convention `quinaries`; null = the school's. */
      angel_dating: clearable(z.enum(['none', 'quinaries'])),
      school: clearable(packChoice),
    })
    .optional(),
  /** Human Design (SPEC §12.12, MM.6). */
  human_design: z
    .strictObject({
      /** The switch (SPEC §5.13): off until true. While it is off nothing of the system is computed, shown, bundled, exported or sent over MCP. */
      enabled: clearable(z.boolean()),
      /** The lunar node: the true node (the default) or the mean node. */
      node: clearable(z.enum(['true', 'mean'])),
      /** A school of the active pack (`default`, `type-narrow`, `authority-by-channel` in the built-in pack); null = the pack's default school. */
      school: clearable(packChoice),
    })
    .optional(),
  /** The Vedic provider (SPEC §12.13, MM.5a). */
  vedic: z
    .strictObject({
      /** The switch (SPEC §5.13): off until true. While it is off nothing of the system is computed, shown, bundled, exported or sent over MCP. */
      enabled: clearable(z.boolean()),
      /** The sidereal zodiac: one of the six ayanamsas (`lahiri` by default). */
      ayanamsa: clearable(z.enum(AYANAMSAS)),
      /** The lunar node of Rahu and Ketu: the true node (the default) or the mean node. */
      node: clearable(z.enum(['true', 'mean'])),
      /** The houses: whole-sign (the default) or equal; any other system is not offered. */
      house_system: clearable(z.enum(['whole-sign', 'equal'])),
      /** The id of a dasha table of the active pack (`vimshottari`, `yogini` in the built-in pack); null = the school's. Checked against the pack at save. */
      dasha_system: clearable(packChoice),
      /** The levels of the dasha shown: 1 to 5 (3 by default); 4 and 5 are marked "not in common use" and appear only in the running chain. */
      dasha_levels: clearable(z.number().int().min(1).max(5)),
      /** The id of a year-length row of the active pack (`sidereal`, `julian`, `tropical`, `savana`); null = the pack's default row. Checked against the pack at save. */
      year_length: clearable(packChoice),
      /** Where the Hindu day begins: at `sunrise` (needs the birth place) or at civil `midnight`; it decides the weekday only. Null = the school's. */
      day_begins: clearable(z.enum(['sunrise', 'midnight'])),
      /** A school of the active pack (`default`, `yogini`, `sign-wide`, `surya-siddhanta-karana` in the built-in pack); null = the pack's default school. */
      school: clearable(packChoice),
      /**
       * The blocks (SPEC §12.13, MM.5b and MM.5d): off unless the person sets them, with no default, so a key that is not set is not passed to the
       * provider and the cache key of every chart stays what it was. `varga_set` and `varga_rules` are ids of the pack's `vargas.yaml`,
       * `ashtakavarga_table` of its `ashtakavarga.yaml` and `rule_set` of its `rules.yaml`; the server checks each against the active pack at save.
       */
      vargas: clearable(z.boolean()),
      varga_set: clearable(packChoice),
      varga_rules: clearable(packChoice),
      ashtakavarga: clearable(z.boolean()),
      ashtakavarga_table: clearable(packChoice),
      rule_held: clearable(z.boolean()),
      rule_set: clearable(packChoice),
    })
    .optional(),
  /** The Feng Shui provider (SPEC §12.14, MM.7). */
  feng_shui: z
    .strictObject({
      /** The switch (SPEC §5.13): off until true. While it is off nothing of the system is computed, shown, bundled, exported or sent over MCP. */
      enabled: clearable(z.boolean()),
      /** Where the Kua year turns: at the instant of 立春 (`lichun`, the default) or at the lunar new year; null = the school's. */
      year_boundary: clearable(z.enum(['lichun', 'lunar_new_year'])),
      /** The year (`YYYY`) or date (`YYYY-MM-DD`) of the annual stars; there is no default, and null clears it (the annual block is then `target_required`). */
      target: clearable(fengShuiTarget),
      /** A school of the active pack (`default`, `lunar-new-year` in the built-in pack); null = the pack's default school. Checked against the pack at save. */
      school: clearable(packChoice),
    })
    .optional(),
  /** The numerology provider (SPEC §12.15, MM.3c). There is no date here: the personal year, month and day are computed on the page from a date typed there and never saved. */
  numerology: z
    .strictObject({
      /** The switch (SPEC §5.13): off until true. While it is off nothing of the system is computed, shown, bundled, exported or sent over MCP. */
      enabled: clearable(z.boolean()),
      /** A school of the active pack (`pythagorean`, `chaldean` in the built-in pack); null = the pack's default school. Checked against the pack at save. */
      school: clearable(packChoice),
      /** The id of a set of master numbers of the pack (`three`, `two`, `none`); null = the school's. The provider checks it against the pack (`OPTION_INVALID`). */
      master_numbers: clearable(packChoice),
      /** Y a consonant (the school's default) or a vowel; null = the school's. */
      y_rule: clearable(z.enum(['consonant', 'vowel'])),
      /** The life path from the reduced day, month and year (`reduce-parts`) or from all the digits of the date (`sum-digits`); null = the school's. */
      life_path_method: clearable(z.enum(['reduce-parts', 'sum-digits'])),
    })
    .optional(),
  /** The gematria provider (SPEC §12.16, MM.3c). */
  gematria: z
    .strictObject({
      /** The switch (SPEC §5.13): off until true. While it is off nothing of the system is computed, shown, bundled, exported or sent over MCP. */
      enabled: clearable(z.boolean()),
      /** A school of the active pack (`default` in the built-in pack, which names the five ciphers); null = the pack's default school. Checked against the pack at save. */
      school: clearable(packChoice),
    })
    .optional(),
  /** The KP provider (SPEC §12.17, MM.5c). The ayanamsa (Krishnamurti) and the house system (Placidus) are fixed and are not keys. */
  kp: z
    .strictObject({
      /** The switch (SPEC §5.13): off until true. While it is off nothing of the system is computed, shown, bundled, exported or sent over MCP. */
      enabled: clearable(z.boolean()),
      /** The lunar node of Rahu and Ketu: the true node (the default) or the mean node. */
      node: clearable(z.enum(['true', 'mean'])),
      /** The sub-sub lord (the fourth lord) of each point: on by default; off leaves it out. */
      sub_sub: clearable(z.boolean()),
      /** A school of the active pack (`default` in the built-in pack, which names the table of 249 parts); null = the pack's default school. Checked against the pack at save. */
      school: clearable(packChoice),
    })
    .optional(),
});
export type ChartSettingsInput = z.input<typeof ChartSettingsInput>;

/** The option groups of `ChartSettingsInput` in a fixed order: `explicitChartKeys` and the settings views read this one list. */
export const CHART_SETTING_GROUPS = [
  'ziwei',
  'bazi',
  'western',
  'western_timing',
  'mesoamerican',
  'hebrew',
  'human_design',
  'vedic',
  'feng_shui',
  'numerology',
  'gematria',
  'kp',
] as const;
export type ChartSettingGroup = (typeof CHART_SETTING_GROUPS)[number];

/** The group with every default applied (what `GET /api/settings/charts` returns, plus `explicit` and `packs`). */
export const ChartSettings = z.strictObject({
  /** The language of the charts as the person chose it (a pre-0058 `ziwei.language` shows here until `language` is set). */
  language: z.enum(CHART_LANGUAGES),
  ziwei: z.strictObject({
    algorithm: z.enum(['default', 'zhongzhou']),
    fix_leap: z.boolean(),
    true_solar_time: z.boolean(),
    year_divide: z.enum(['normal', 'exact']),
    horoscope_divide: z.enum(['normal', 'exact']),
    age_divide: z.enum(['normal', 'birthday']),
    gender_other_as: z.enum(['female', 'male']).nullable(),
    language: z.enum(CHART_LANGUAGES),
    school: packChoice.nullable(),
  }),
  bazi: z.strictObject({
    school: packChoice.nullable(),
    bazi_true_solar_time: z.boolean(),
    jie_boundary: z.enum(['exact', 'day']),
    yun_method: z.enum(['three_days', 'minute']),
    late_zi_next_day: z.boolean().nullable(),
    show_nayin: z.boolean(),
    show_twelve_stages: z.boolean(),
  }),
  western: z.strictObject({
    house_system: z.enum(HOUSE_SYSTEMS),
    zodiac: z.enum(['tropical', 'sidereal']),
    ayanamsa: z.enum(AYANAMSAS),
    node: z.enum(['true', 'mean']),
    lilith: z.enum(['none', 'mean', 'true']),
    extra_bodies: z.array(packChoice),
    orb_preset: packChoice.nullable(),
    minor_aspects: z.boolean(),
    /** The extra natal blocks: present only when the person set them (no default, SPEC §12.4). */
    lots: z.boolean().optional(),
    lot_set: packChoice.optional(),
    sect_rule: packChoice.optional(),
    patterns: z.boolean().optional(),
    parallels: z.boolean().optional(),
    fixed_stars: z.boolean().optional(),
    star_set: packChoice.optional(),
    /** The overrides the person set (empty = the preset's own orbs). Not the effective orbs: those come from the pack (`GET /api/methods/:ref/data`). */
    orbs: z.record(packChoice, orb),
  }),
  western_timing: z.strictObject({
    enabled: z.boolean(),
    solar_arc: z.enum(['true', 'naibod']).nullable(),
    progression_year_length: packChoice.nullable(),
    profection_rulers: packChoice.nullable(),
  }),
  mesoamerican: z.strictObject({
    enabled: z.boolean(),
    correlation: z.number().int().min(300_000).max(1_000_000).nullable(),
    aztec_alignment: packChoice.nullable(),
    school: packChoice.nullable(),
    show_kiche: z.boolean(),
    /** Present only when the person set it (no default: absent = the built-in set), like `western.lots`. */
    glyph_set: z.string().regex(GLYPH_SET_SETTING_RE).optional(),
  }),
  hebrew: z.strictObject({
    enabled: z.boolean(),
    day_begins: z.enum(['midnight', 'sunset']).nullable(),
    angel_dating: z.enum(['none', 'quinaries']).nullable(),
    school: packChoice.nullable(),
  }),
  human_design: z.strictObject({
    enabled: z.boolean(),
    node: z.enum(['true', 'mean']),
    school: packChoice.nullable(),
  }),
  vedic: z.strictObject({
    enabled: z.boolean(),
    ayanamsa: z.enum(AYANAMSAS),
    node: z.enum(['true', 'mean']),
    house_system: z.enum(['whole-sign', 'equal']),
    dasha_system: packChoice.nullable(),
    dasha_levels: z.number().int().min(1).max(5),
    year_length: packChoice.nullable(),
    day_begins: z.enum(['sunrise', 'midnight']).nullable(),
    school: packChoice.nullable(),
    /** The blocks: present only when the person set them (no default, SPEC §12.13), like `western.lots`. */
    vargas: z.boolean().optional(),
    varga_set: packChoice.optional(),
    varga_rules: packChoice.optional(),
    ashtakavarga: z.boolean().optional(),
    ashtakavarga_table: packChoice.optional(),
    rule_held: z.boolean().optional(),
    rule_set: packChoice.optional(),
  }),
  feng_shui: z.strictObject({
    enabled: z.boolean(),
    year_boundary: z.enum(['lichun', 'lunar_new_year']).nullable(),
    /** Null until the person types one: there is no default. */
    target: fengShuiTarget.nullable(),
    school: packChoice.nullable(),
  }),
  numerology: z.strictObject({
    enabled: z.boolean(),
    school: packChoice.nullable(),
    master_numbers: packChoice.nullable(),
    y_rule: z.enum(['consonant', 'vowel']).nullable(),
    life_path_method: z.enum(['reduce-parts', 'sum-digits']).nullable(),
  }),
  gematria: z.strictObject({
    enabled: z.boolean(),
    school: packChoice.nullable(),
  }),
  kp: z.strictObject({
    enabled: z.boolean(),
    node: z.enum(['true', 'mean']),
    sub_sub: z.boolean(),
    school: packChoice.nullable(),
  }),
});
export type ChartSettings = z.infer<typeof ChartSettings>;
/** The Western timing group of `ChartSettings` (defaults applied) and of `ChartSettingsInput` (every key optional). */
export type WesternTimingSettings = ChartSettings['western_timing'];
export type WesternTimingSettingsInput = NonNullable<ChartSettingsInput['western_timing']>;
/** The Mesoamerican group of `ChartSettings` (defaults applied) and of `ChartSettingsInput` (every key optional). */
export type MesoamericanChartSettings = ChartSettings['mesoamerican'];
export type MesoamericanChartSettingsInput = NonNullable<ChartSettingsInput['mesoamerican']>;
/** The Hebrew group of `ChartSettings` (defaults applied) and of `ChartSettingsInput` (every key optional). */
export type HebrewChartSettings = ChartSettings['hebrew'];
export type HebrewChartSettingsInput = NonNullable<ChartSettingsInput['hebrew']>;
/** The Human Design group of `ChartSettings` (defaults applied) and of `ChartSettingsInput` (every key optional). */
export type HumanDesignChartSettings = ChartSettings['human_design'];
export type HumanDesignChartSettingsInput = NonNullable<ChartSettingsInput['human_design']>;
/** The Vedic group of `ChartSettings` (defaults applied) and of `ChartSettingsInput` (every key optional). */
export type VedicChartSettings = ChartSettings['vedic'];
export type VedicChartSettingsInput = NonNullable<ChartSettingsInput['vedic']>;
/** The Feng Shui group of `ChartSettings` (defaults applied) and of `ChartSettingsInput` (every key optional). */
export type FengShuiChartSettings = ChartSettings['feng_shui'];
export type FengShuiChartSettingsInput = NonNullable<ChartSettingsInput['feng_shui']>;
/** The numerology group of `ChartSettings` (defaults applied) and of `ChartSettingsInput` (every key optional). */
export type NumerologyChartSettings = ChartSettings['numerology'];
export type NumerologyChartSettingsInput = NonNullable<ChartSettingsInput['numerology']>;
/** The gematria group of `ChartSettings` (defaults applied) and of `ChartSettingsInput` (every key optional). */
export type GematriaChartSettings = ChartSettings['gematria'];
export type GematriaChartSettingsInput = NonNullable<ChartSettingsInput['gematria']>;
/** The KP group of `ChartSettings` (defaults applied) and of `ChartSettingsInput` (every key optional). */
export type KpChartSettings = ChartSettings['kp'];
export type KpChartSettingsInput = NonNullable<ChartSettingsInput['kp']>;

/** The defaults (ADR-0046, ADR-0051, ADR-0052). A school or a preset may decide a key the person did not set. */
export const DEFAULT_CHART_SETTINGS: ChartSettings = {
  language: 'auto',
  ziwei: {
    algorithm: 'default',
    fix_leap: true,
    true_solar_time: false,
    year_divide: 'normal',
    horoscope_divide: 'normal',
    age_divide: 'normal',
    gender_other_as: null,
    language: 'auto',
    school: null,
  },
  bazi: {
    school: null,
    bazi_true_solar_time: false,
    jie_boundary: 'exact',
    yun_method: 'three_days',
    late_zi_next_day: null,
    show_nayin: false,
    show_twelve_stages: false,
  },
  western: {
    house_system: 'placidus',
    zodiac: 'tropical',
    ayanamsa: 'lahiri',
    node: 'true',
    lilith: 'none',
    extra_bodies: [],
    orb_preset: null,
    minor_aspects: false,
    orbs: {},
  },
  western_timing: {
    enabled: false,
    solar_arc: null,
    progression_year_length: null,
    profection_rulers: null,
  },
  mesoamerican: {
    enabled: false,
    correlation: null,
    aztec_alignment: null,
    school: null,
    show_kiche: false,
  },
  hebrew: { enabled: false, day_begins: null, angel_dating: null, school: null },
  human_design: { enabled: false, node: 'true', school: null },
  vedic: {
    enabled: false,
    ayanamsa: 'lahiri',
    node: 'true',
    house_system: 'whole-sign',
    dasha_system: null,
    dasha_levels: 3,
    year_length: null,
    day_begins: null,
    school: null,
  },
  feng_shui: { enabled: false, year_boundary: null, target: null, school: null },
  numerology: {
    enabled: false,
    school: null,
    master_numbers: null,
    y_rule: null,
    life_path_method: null,
  },
  gematria: { enabled: false, school: null },
  kp: { enabled: false, node: 'true', sub_sub: true, school: null },
};

/**
 * Whether the Western timing view is on (SPEC §12.11). It has no chart id, so `enabledChartIds` never sees it: the route, the web and
 * every other reader of this switch ask here. Unset, null and false are off.
 */
export const timingEnabled = (
  charts:
    | { readonly western_timing?: { readonly enabled?: boolean | null | undefined } | undefined }
    | undefined,
): boolean => charts?.western_timing?.enabled === true;

/** The keys the person set (not null): a school's convention gives way to these. */
const given = <T extends object>(o: T | undefined) =>
  Object.fromEntries(
    Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== null),
  ) as Partial<T>;

/** The chart language the person chose: `language`, else the pre-0058 `ziwei.language`, else `auto`. */
export const chartLanguageChoice = (input: ChartSettingsInput | undefined): ChartLanguageChoice =>
  input?.language ?? input?.ziwei?.language ?? 'auto';

/**
 * The language the charts are written in, for an interface language. `auto` is the interface language (English for
 * a locale without chart words), so Traditional stays Traditional. Used by the page, the copy and the prompt variables.
 */
export function chartLanguageFor(
  choice: ChartLanguageChoice,
  uiLocale: string,
): 'zh-CN' | 'zh-TW' | 'en' {
  const want = choice === 'auto' ? uiLocale : choice;
  if (/^zh[-_](TW|HK|MO|Hant)\b/i.test(want)) return 'zh-TW';
  return /^zh\b/i.test(want) ? 'zh-CN' : 'en';
}

/** `input` over the defaults, key by key. */
export function resolveChartSettings(input: ChartSettingsInput | undefined): ChartSettings {
  const d = DEFAULT_CHART_SETTINGS;
  const language = chartLanguageChoice(input);
  return {
    language,
    ziwei: { ...d.ziwei, ...given(input?.ziwei), language } as ChartSettings['ziwei'],
    bazi: { ...d.bazi, ...given(input?.bazi) } as ChartSettings['bazi'],
    western: {
      ...d.western,
      ...given(input?.western),
      orbs: given(input?.western?.orbs) as ChartSettings['western']['orbs'],
    } as ChartSettings['western'],
    western_timing: {
      ...d.western_timing,
      ...given(input?.western_timing),
    } as ChartSettings['western_timing'],
    mesoamerican: {
      ...d.mesoamerican,
      ...given(input?.mesoamerican),
    } as ChartSettings['mesoamerican'],
    hebrew: { ...d.hebrew, ...given(input?.hebrew) } as ChartSettings['hebrew'],
    human_design: {
      ...d.human_design,
      ...given(input?.human_design),
    } as ChartSettings['human_design'],
    vedic: { ...d.vedic, ...given(input?.vedic) } as ChartSettings['vedic'],
    feng_shui: { ...d.feng_shui, ...given(input?.feng_shui) } as ChartSettings['feng_shui'],
    numerology: { ...d.numerology, ...given(input?.numerology) } as ChartSettings['numerology'],
    gematria: { ...d.gematria, ...given(input?.gematria) } as ChartSettings['gematria'],
    kp: { ...d.kp, ...given(input?.kp) } as ChartSettings['kp'],
  };
}

/**
 * The keys the person set, as `group.key` (orbs: `western.orbs` when any override is set), in a fixed order.
 * Only these are passed to a provider, so a school's conventions decide the others.
 */
export function explicitChartKeys(input: ChartSettingsInput | undefined): string[] {
  const out: string[] = [];
  for (const group of CHART_SETTING_GROUPS) {
    const o = given(input?.[group] as object | undefined) as Record<string, unknown>;
    for (const k of Object.keys(o)) {
      if (group === 'western' && k === 'orbs')
        if (Object.keys(given(o[k] as object)).length === 0) continue;
      out.push(`${group}.${k}`);
    }
  }
  return out;
}

const settingsFields = {
  name: z.string().trim().min(1).max(100),
  tz: IanaTz,
  /**
   * Legacy content locale chain (`["zh-CN", "zh-TW", "en"]`). Kept so existing databases, mirrors and
   * clients still round-trip; since ADR-0020 nothing resolves text with it (`effectiveLocaleChain`
   * does). Optional on write.
   */
  locale_chain: z
    .array(Locale)
    .min(1)
    .max(10)
    .refine(unique, { message: 'Locales repeat', params: { code: 'DUPLICATE' } })
    .default(() => [...DEFAULT_LOCALE_CHAIN]),
  ui_locale: UiLocale,
  /** Language of card names, meanings and bundle text: `auto` follows `ui_locale`, else a BCP 47 tag. */
  card_language: z.union([z.literal(CARD_LANGUAGE_AUTO), Locale]).default(CARD_LANGUAGE_AUTO),
  /** Deck and spread ids (not refs): new readings pin the newest installed version. */
  default_deck_id: PackId.nullable(),
  default_spread_id: PackId.nullable(),
  /** Daily-draw streak counters (SPEC §8.4); off by default. */
  show_streaks: z.boolean(),
  /** Default profile per destination; owner's own readings default to `none`. */
  redaction_defaults: z.strictObject({ clipboard: RedactionProfile, file: RedactionProfile }),
  /**
   * How a new person or thing appears in exports until you choose otherwise (ADR-0024). The entity form
   * starts from it; clients are never below `pseudonymize` whatever it says.
   */
  default_entity_redaction: RedactionProfile.default('none'),
  bundle_defaults: z.strictObject({
    template_id: TemplateId.nullable(),
    max_tokens: z.int().min(500).max(60_000),
  }),
  saved_filters: z
    .array(SavedFilter)
    .max(50)
    .refine((fs) => unique(fs.map((f) => f.name)), {
      message: 'Saved filter names repeat',
      params: { code: 'DUPLICATE' },
    }),
  /** lunar provider: 23:00–23:59 takes the next day's day 干支 (SPEC §12.2). */
  late_zi_next_day: z.boolean().default(false),
  /**
   * SPEC §10.5 options of `pseudonymize` (and `strip` where they apply); off by default, except
   * `redact_unlinked_names` (ADR-0031): under `pseudonymize` or `strip` the owner's own clipboard and file
   * exports also replace the names of people who are not linked to the reading (MCP apps always do).
   */
  redaction_options: z
    .strictObject({
      keep_birth_data: z.boolean().default(false),
      keep_locations: z.boolean().default(false),
      coarsen_dates: z.enum(['month']).nullable().default(null),
      /** Absent means on (older documents). Optional only so older callers still compile. */
      redact_unlinked_names: z.boolean().optional(),
    })
    .default({
      keep_birth_data: false,
      keep_locations: false,
      coarsen_dates: null,
      redact_unlinked_names: true,
    }),
  /** Nightly backup and mirror export inside the server (SPEC §14.2); `backup_time` is local time in `tz`. */
  backup_enabled: z.boolean().default(true),
  backup_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm')
    .default('03:30'),
  /** How many backup archives to keep in `<data>/backups` (the newest N). */
  backup_keep: z.int().min(1).max(60).default(7),
  /**
   * Method packs (ADR-0045): `active` maps a method adapter (`iching`) to the id of the method pack new readings use.
   * Absent or without the adapter: the built-in. Only the person sets it; nothing changes it automatically.
   */
  method_packs: z
    .strictObject({ active: z.record(z.string().regex(/^[a-z][a-z0-9-]*$/), PackId) })
    .optional(),
  /**
   * Guide packs (ADR-0079): `active` maps a guide scope (`tarot`) to the id of the guide pack whose words are shown for it.
   * Absent or without the scope: the built-in guide of the scope. Only the person sets it; importing or updating a guide
   * never changes it, and MCP has no write path to it.
   */
  guide_packs: z
    .strictObject({ active: z.record(z.string().regex(/^[a-z][a-z0-9-]*$/), PackId) })
    .optional(),
  /** Chart settings (ADR-0047). Absent means the defaults of `ChartSettings`; `GET/PATCH /api/settings/charts` read and merge. */
  charts: ChartSettingsInput.optional(),
  /**
   * The chart style (ADR-0075) per picture family: the id of a method pack with `adapter: chart-style`. Absent or without the
   * family: the default style. It lives apart from `charts` on purpose: a style changes how a chart is drawn, never what it
   * says, so it must not enter the providers' options or make a stored chart stale. Only the person sets it.
   */
  chart_styles: z
    .strictObject({
      western: PackId.optional(),
      ziwei: PackId.optional(),
      bazi: PackId.optional(),
      // The North and South Indian square pictures of the Vedic chart (MM.5f): both kinds share this family.
      vedic: PackId.optional(),
      // The calendar and cycle diagrams (MM.D): the Mesoamerican birth picture and the two Feng Shui pictures share this family.
      cycles: PackId.optional(),
    })
    .optional(),
  /**
   * The diagram packs (ADR-0134) a person chose: the kind ids (`pack:<id>/<name>`) their chart tabs and picker offer. Absent or
   * empty: none. Installing a pack never adds one (ADR-0045 decision 3); only the person sets it. Like `chart_styles` it is saved
   * with `PUT /api/settings`, and a save that leaves the group out keeps the stored one (N12).
   */
  chart_diagrams: ChartDiagrams.optional(),
  /**
   * Beginner mode (ADR-0078): small (i) buttons that explain terms. Absent means off, so old documents and clients are
   * unchanged (the same trick as `method_packs`, ADR-0045). It only changes what the screen shows; it adds nothing to
   * bundles, exports or MCP responses.
   */
  beginner_mode: z.boolean().optional(),
  /** When the first-run question about Beginner mode was answered; present means it is never asked again. */
  help_asked_at: Timestamp.optional(),
  /**
   * Server-side compute for the Reverse engineer (MRE contract section 8). Absent means `DEFAULT_COMPUTE_PERSON` (on); it is
   * only effective while the operator allows it (`SESHATLAS_COMPUTE_SERVER_ENABLED`). Only the person sets it.
   */
  compute: ComputePerson.optional(),
  /**
   * M9 Professional (ADR-0115): the switch, the practitioner's name and the disclaimers library. Absent means
   * `DEFAULT_PROFESSIONAL` (off), so old documents and clients are unchanged (the same trick as `compute`).
   */
  professional: ProfessionalSettings.optional(),
  /**
   * How I Ching casts are shown and entered (ADR-0161). Absent means `DEFAULT_ICHING`, so old documents and clients are unchanged
   * (the same trick as `professional`). It never changes what a cast stores.
   */
  iching: IChingSettings.optional(),
};

/** `PUT /api/settings` (whole document). */
export const SettingsInput = z.strictObject(settingsFields);
export type SettingsInput = z.input<typeof SettingsInput>;

export const Settings = z.object({
  ...settingsFields,
  tz: z.string(),
  /** Subscribe URL with its secret token, or null while the feed is off. */
  ics_feed_url: z.string().nullable(),
  /** Context providers computed at save time (`SESHATLAS_PROVIDERS`, operator setting; read-only). */
  providers: z.array(z.string()),
  updated_at: Timestamp,
});
export type Settings = z.infer<typeof Settings>;
