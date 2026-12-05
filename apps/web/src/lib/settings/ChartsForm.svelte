<script lang="ts">
  // The form of the chart options (SPEC §12.4-12.6, ADR-0047, ADR-0055). Every default is marked and each option
  // says in a sentence what it changes. An option that a school of the chart-data pack may decide has a "Not set"
  // choice: only what the person sets here is sent, and it wins over the school. Saved through
  // PATCH /api/settings/charts, which merges (null clears a key); stored charts become stale and recompute on use.
  import {
    AYANAMSAS,
    ChartSettingsInput,
    type ChartSettingsView,
    DEFAULT_WESTERN_DATA,
    DEFAULT_WESTERN_TIMING,
    type EphemerisStatus,
    HEBREW_ANGEL_DATING,
    HEBREW_DAY_BEGINS,
    HOUSE_SYSTEMS,
    type MethodDataView,
    type MethodSummary,
    resolveChartSettings,
  } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import { glyphSets } from '../charts/glyph-sets.svelte.js';
  import { capitalized, pickName } from '../charts/labels.js';
  import Select from '../components/Select.svelte';
  import Switch from '../components/Switch.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { type MessageKey, t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import EphemerisStatusView from './EphemerisStatus.svelte';
  import GlyphUpload from './GlyphUpload.svelte';
  import SettingsSection from './SettingsSection.svelte';

  interface Props {
    view: ChartSettingsView;
    methods: readonly MethodSummary[];
    ephemeris: EphemerisStatus | null;
    westData: MethodDataView | null;
    /** The Mesoamerican pack's data (its correlation and Aztec alignment rows); absent or null: those two choices are not offered. */
    mmData?: MethodDataView | null;
    /** The Vedic pack's data (its dasha systems and year-length rows); absent or null: those two choices are not offered. */
    vedicData?: MethodDataView | null;
  }
  let { view, methods, ephemeris, westData, mmData = null, vedicData = null }: Props = $props();

  const v0 = untrack(() => view);
  const DEFAULTS = resolveChartSettings(undefined);
  type Z = ChartSettingsView['ziwei'];
  type Tri = '' | 'on' | 'off';

  // What the person set (the keys the server lists as explicit) starts as itself; everything else starts "Not set".
  const ex = (key: string) => v0.explicit.includes(key);
  const asTri = (key: string, v: boolean): Tri => (ex(key) ? (v ? 'on' : 'off') : '');
  const asEnum = <T extends string>(key: string, v: T): T | '' => (ex(key) ? v : '');
  const fromTri = (v: Tri) => (v === '' ? null : v === 'on');

  let zSchool = $state(v0.ziwei.school ?? '');
  let algorithm = $state<Z['algorithm'] | ''>(asEnum('ziwei.algorithm', v0.ziwei.algorithm));
  let fixLeap = $state<Tri>(asTri('ziwei.fix_leap', v0.ziwei.fix_leap));
  let trueSolar = $state<Tri>(asTri('ziwei.true_solar_time', v0.ziwei.true_solar_time));
  let yearDivide = $state<Z['year_divide'] | ''>(asEnum('ziwei.year_divide', v0.ziwei.year_divide));
  let horoscopeDivide = $state<Z['horoscope_divide'] | ''>(
    asEnum('ziwei.horoscope_divide', v0.ziwei.horoscope_divide),
  );
  let ageDivide = $state<Z['age_divide'] | ''>(asEnum('ziwei.age_divide', v0.ziwei.age_divide));
  let genderOther = $state<'none' | 'female' | 'male'>(v0.ziwei.gender_other_as ?? 'none');
  let language = $state<ChartSettingsView['language']>(v0.language);

  let bSchool = $state(v0.bazi.school ?? '');
  let yunMethod = $state<'three_days' | 'minute' | ''>(
    asEnum('bazi.yun_method', v0.bazi.yun_method),
  );
  let jieBoundary = $state<'exact' | 'day' | ''>(asEnum('bazi.jie_boundary', v0.bazi.jie_boundary));
  let baziSolar = $state<Tri>(asTri('bazi.bazi_true_solar_time', v0.bazi.bazi_true_solar_time));
  let showNayin = $state<Tri>(asTri('bazi.show_nayin', v0.bazi.show_nayin));
  let showStages = $state<Tri>(asTri('bazi.show_twelve_stages', v0.bazi.show_twelve_stages));

  let houseSystem = $state(v0.western.house_system);
  let zodiac = $state(v0.western.zodiac);
  let ayanamsa = $state(v0.western.ayanamsa);
  let node = $state(v0.western.node);
  let lilith = $state(v0.western.lilith);
  let extra = $state<string[]>([...v0.western.extra_bodies]);
  let orbPreset = $state(v0.western.orb_preset ?? '');
  let minor = $state(v0.western.minor_aspects);
  // The extra natal blocks (SPEC §12.4): off unless set, so a switch turned off sends null and the key is absent again.
  let lots = $state(v0.western.lots === true);
  let lotSet = $state(v0.western.lot_set ?? '');
  let sectRule = $state(v0.western.sect_rule ?? '');
  let patterns = $state(v0.western.patterns === true);
  let parallels = $state(v0.western.parallels === true);
  let fixedStars = $state(v0.western.fixed_stars === true);
  let starSet = $state(v0.western.star_set ?? '');
  let orbs = $state<Record<string, number | string | null>>({ ...v0.western.orbs });
  let orbErrors = $state<Record<string, string>>({});
  // The Mesoamerican calendars (SPEC §12.9): a switch (off until on) and the options that show only while it is on.
  let mmOn = $state(v0.mesoamerican.enabled);
  let mmSchool = $state(v0.mesoamerican.school ?? '');
  let mmCorrelation = $state(
    v0.mesoamerican.correlation === null ? '' : String(v0.mesoamerican.correlation),
  );
  let mmAlignment = $state(v0.mesoamerican.aztec_alignment ?? '');
  let mmKiche = $state(v0.mesoamerican.show_kiche);
  // The day-sign glyph set: '' is the built-in set (saved as null), 'none' no glyphs, anything else the id of one of the person's own
  // sets. `glyphSaved` is what the server holds, so a save sends this choice only when it changed, and a change back is a change.
  let mmGlyph = $state(v0.mesoamerican.glyph_set ?? '');
  let glyphSaved = $state(v0.mesoamerican.glyph_set ?? '');
  // Vedic (SPEC §12.13): a switch (off until on) and the options that show only while it is on. The ayanamsa, node, house system, levels and
  // day rule are fixed lists of the provider; the school, the dasha system and the year length come from the pack in use.
  let vdOn = $state(v0.vedic.enabled);
  let vdAyanamsa = $state(v0.vedic.ayanamsa);
  let vdNode = $state(v0.vedic.node);
  let vdHouse = $state(v0.vedic.house_system);
  let vdSystem = $state(v0.vedic.dasha_system ?? '');
  let vdLevels = $state(String(v0.vedic.dasha_levels));
  let vdYear = $state(v0.vedic.year_length ?? '');
  let vdDay = $state<'' | 'sunrise' | 'midnight'>(v0.vedic.day_begins ?? '');
  let vdSchool = $state(v0.vedic.school ?? '');
  // The three blocks (MM.5b, MM.5d): off unless set; a choice counts only while its switch is on.
  let vdVargas = $state(v0.vedic.vargas === true);
  let vdVargaSet = $state(v0.vedic.varga_set ?? '');
  let vdVargaRules = $state(v0.vedic.varga_rules ?? '');
  let vdAv = $state(v0.vedic.ashtakavarga === true);
  let vdAvTable = $state(v0.vedic.ashtakavarga_table ?? '');
  let vdRuleHeld = $state(v0.vedic.rule_held === true);
  // What the server holds for the three block switches: a save sends a block's keys while its switch is on or was saved on, so a switch turned on,
  // saved and turned off again in the same form session still sends the clearing nulls (`v0` is read once and never sees the first save).
  let vdVargasSaved = $state(v0.vedic.vargas === true);
  let vdAvSaved = $state(v0.vedic.ashtakavarga === true);
  let vdRuleHeldSaved = $state(v0.vedic.rule_held === true);
  let vdRuleSet = $state(v0.vedic.rule_set ?? '');
  // KP (SPEC §12.17): a switch (off until on) and the options that show only while it is on. The node is one of two fixed values and the
  // sub-sub lord a switch (on by default); the ayanamsa and the house system are fixed and are not options. Only the school comes from the pack in use.
  let kpOn = $state(v0.kp.enabled);
  let kpNode = $state(v0.kp.node);
  let kpSubSub = $state(v0.kp.sub_sub);
  let kpSchool = $state(v0.kp.school ?? '');
  // Numerology and gematria (SPEC §12.15, §12.16): a switch each (off until on) and the options that show only while it is on. The sets of
  // master numbers are those of the built-in pack, the others are fixed lists of the provider; the school comes from the pack in use.
  // There is no date here: the personal year, month and day are worked out on the page from a date typed there and never saved.
  let numOn = $state(v0.numerology.enabled);
  let numSchool = $state(v0.numerology.school ?? '');
  let numMasters = $state(v0.numerology.master_numbers ?? '');
  let numY = $state<'' | 'consonant' | 'vowel'>(v0.numerology.y_rule ?? '');
  let numLifePath = $state<'' | 'reduce-parts' | 'sum-digits'>(
    v0.numerology.life_path_method ?? '',
  );
  let gemOn = $state(v0.gematria.enabled);
  let gemSchool = $state(v0.gematria.school ?? '');
  // Feng Shui (SPEC §12.14): a switch (off until on) and the options that show only while it is on. The year boundary is one of two fixed
  // values and the school comes from the pack in use; the target (a year or a date) has no default and is empty until the person types one.
  let fsOn = $state(v0.feng_shui.enabled);
  let fsBoundary = $state<'' | 'lichun' | 'lunar_new_year'>(v0.feng_shui.year_boundary ?? '');
  let fsTarget = $state(v0.feng_shui.target ?? '');
  let fsTargetError = $state('');
  let fsSchool = $state(v0.feng_shui.school ?? '');
  // Human Design (SPEC §12.12): a switch (off until on) and the two options that show only while it is on. The node is one of two fixed
  // values; only the school comes from the pack in use.
  let hdOn = $state(v0.human_design.enabled);
  let hdNode = $state(v0.human_design.node);
  let hdSchool = $state(v0.human_design.school ?? '');
  // The Hebrew date (SPEC §12.10): a switch (off until on) and the options that show only while it is on. The day rule and the
  // dating are fixed lists of the provider; only the school comes from the pack in use.
  let heOn = $state(v0.hebrew.enabled);
  let heSchool = $state(v0.hebrew.school ?? '');
  let heDayBegins = $state<'' | (typeof HEBREW_DAY_BEGINS)[number]>(v0.hebrew.day_begins ?? '');
  let heAngelDating = $state<'' | (typeof HEBREW_ANGEL_DATING)[number]>(
    v0.hebrew.angel_dating ?? '',
  );
  // The Western timing view (SPEC §12.11): a switch (off until on) and the three options that show only while it is on. The rows come
  // from the pack in use; the solar arc is one of two fixed kinds.
  let wtOn = $state(v0.western_timing.enabled);
  let wtArc = $state<'' | 'true' | 'naibod'>(v0.western_timing.solar_arc ?? '');
  let wtYear = $state(v0.western_timing.progression_year_length ?? '');
  let wtRulers = $state(v0.western_timing.profection_rulers ?? '');
  let busy = $state(false);
  let error = $state.raw<unknown>(null);

  // The default is named in the option's label.
  const mark = <V extends string>(value: V, label: string, def: V) => ({
    value,
    label: value === def ? t('charts.set.default', { label }) : label,
  });
  const unset = { value: '' as const, label: t('charts.set.unset') };
  const triOptions = (def: boolean) => [
    unset,
    mark<'on' | 'off'>('on', t('charts.set.on'), def ? 'on' : 'off'),
    mark<'on' | 'off'>('off', t('charts.set.off'), def ? 'on' : 'off'),
  ];
  const onOff = (def: boolean) => t(def ? 'charts.set.defaultOn' : 'charts.set.defaultOff');
  const word = (key: string, fallback: string) => {
    const text = t(key as MessageKey);
    return text === key ? fallback : text;
  };

  // The chart-data pack in use per chart (Settings, Packs) and what it offers.
  const packOf = (adapter: string) =>
    methods.find((m) => m.adapter === adapter && m.active) ??
    methods.find((m) => m.adapter === adapter && m.default);
  const ziweiPack = $derived(packOf('ziwei'));
  const baziPack = $derived(packOf('bazi'));
  const westPack = $derived(packOf('western-astrology'));
  const mmPack = $derived(packOf('mesoamerican'));
  const hePack = $derived(packOf('hebrew'));
  const hdPack = $derived(packOf('human-design'));
  const vdPack = $derived(packOf('vedic'));
  const kpPack = $derived(packOf('kp'));
  const fsPack = $derived(packOf('feng-shui'));
  const numPack = $derived(packOf('numerology'));
  const gemPack = $derived(packOf('gematria'));
  // shortcut: the three sets of master numbers of the built-in pack are listed here, not read from the pack data; a pack with other sets
  // is read like the Mesoamerican rows when one exists. A saved id the list lacks is kept, named and clearable (see `masterOptions`).
  const MASTER_SETS = ['three', 'two', 'none'] as const;
  const packsHref = `${resolve('/settings/packs')}#methods`;

  type Choice = { id: string; name: string; description: string | null; source: string | null };
  function schoolOptions(pack: MethodSummary | undefined, current: string) {
    const schools: Choice[] = [...(pack?.schools ?? [])];
    const fallback = schools.find((s) => s.id === pack?.default_school);
    return [
      {
        value: '',
        label: fallback
          ? t('charts.set.schoolDefault', { name: fallback.name })
          : t('charts.set.schoolDefaultNone'),
      },
      ...schools.map((s) => ({ value: s.id, label: s.name })),
      // A school the pack in use does not have (the pack was changed): kept, named, and clearable.
      ...(current && !schools.some((s) => s.id === current)
        ? [{ value: current, label: t('charts.set.schoolGone', { id: current }) }]
        : []),
    ];
  }
  function schoolHint(
    pack: MethodSummary | undefined,
    current: string,
    fallback: MessageKey = 'charts.set.schoolHint',
  ) {
    const s = pack?.schools?.find((x) => x.id === (current || pack.default_school)) ?? undefined;
    return [
      s?.description ?? t(fallback),
      s?.source ? t('charts.set.schoolSource', { source: s.source }) : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  // The western pack's data: presets, aspects and bodies (the built-in lists when the pack data did not load).
  type WestPreset = {
    id: string;
    name: string;
    description: string | null;
    by?: string;
    orbs?: Record<string, number>;
  };
  type WestAspect = { id: string; name: string; kind: string };
  type WestBody = { id: string; name: string; group: string };
  const wd = $derived(
    westData?.data as
      | {
          presets?: WestPreset[];
          default_preset?: string | null;
          aspects?: WestAspect[];
          bodies?: WestBody[];
          lot_sets?: MmRow[];
          sect_rules?: MmRow[];
          star_sets?: MmRow[];
          year_lengths?: MmRow[];
          rulership_sets?: MmRow[];
        }
      | undefined,
  );
  const presets = $derived<WestPreset[]>(wd?.presets ?? westPack?.presets ?? []);
  const defaultPreset = $derived(wd?.default_preset ?? westPack?.default_preset ?? null);
  const preset = $derived(presets.find((p) => p.id === (orbPreset || defaultPreset)));
  const aspects = $derived<WestAspect[]>(
    wd?.aspects ??
      DEFAULT_WESTERN_DATA.aspects.map((a) => ({
        id: a.id,
        name: pickName(a.names) ?? a.id,
        kind: a.kind,
      })),
  );
  const shownAspects = $derived(aspects.filter((a) => a.kind === 'major' || minor));
  const bodies = $derived<WestBody[]>(
    (
      wd?.bodies ??
      DEFAULT_WESTERN_DATA.bodies.map((b) => ({
        id: b.id,
        name: pickName(b.names) ?? b.id,
        group: b.group,
      }))
    ).filter((b) => b.group === 'asteroid'),
  );
  const byBody = $derived(preset?.by === 'body');
  const presetOrb = (id: string): number | undefined => preset?.orbs?.[id];
  const swiss = $derived(ephemeris === null || ephemeris.backend === 'swiss');
  const asteroids = $derived(ephemeris?.asteroids_available ?? true);

  // The Mesoamerican pack's rows, as `GET /api/methods/:ref/data` sends them (the values come from the pack, never from here).
  type MmRow = { id: string; name?: string; jdn?: number; source?: string | null };
  const mmRows = $derived(
    mmData?.data as { correlations?: MmRow[]; aztec_alignments?: MmRow[] } | undefined,
  );
  const mmCorrelations = $derived(mmRows?.correlations);
  const mmAlignments = $derived(mmRows?.aztec_alignments);
  // The glyph choice: the built-in set, no glyphs, each of the person's own sets the server lists, and (never offered otherwise) the
  // stored id when the server does not list it: named as lost until the list is read, then selected so the person can pick another.
  $effect(() => {
    // Untracked: reading the list inside `load` must not re-run this when the list arrives.
    if (mmOn) untrack(() => glyphSets.load(true)).catch(() => {});
  });
  const glyphOptions = $derived.by(() => {
    const listed = glyphSets.items ?? [];
    const lost =
      glyphSaved !== '' && glyphSaved !== 'none' && !listed.some((s) => s.id === glyphSaved);
    return [
      { value: '', label: t('charts.set.mmGlyphBuiltin') },
      { value: 'none', label: t('charts.set.mmGlyphNone') },
      ...listed.map((s) => ({
        value: s.id,
        label: t('charts.set.mmGlyphLocal', { name: s.name, licence: s.licence }),
      })),
      ...(lost
        ? [{ value: glyphSaved, label: glyphSets.items ? t('charts.set.mmGlyphGone') : glyphSaved }]
        : []),
    ];
  });
  /** A select over rows: "Not set", each row (value `keyOf`), and a saved value the pack in use no longer has (kept, named, clearable). */
  function rowOptions(
    rows: readonly MmRow[],
    current: string,
    keyOf: (r: MmRow) => string,
    none: { value: ''; label: string } = unset,
  ) {
    return [
      none,
      ...rows.map((r) => ({ value: keyOf(r), label: r.name || keyOf(r) })),
      ...(current && !rows.some((r) => keyOf(r) === current)
        ? [{ value: current, label: t('charts.set.schoolGone', { id: current }) }]
        : []),
    ];
  }
  function rowHint(
    rows: readonly MmRow[],
    current: string,
    base: MessageKey,
    keyOf: (r: MmRow) => string,
  ) {
    const source = rows.find((r) => keyOf(r) === current)?.source;
    return [t(base), source ? t('charts.set.schoolSource', { source }) : '']
      .filter(Boolean)
      .join(' ');
  }
  // The Vedic pack's rows (`data.dasha_systems`, `data.year_lengths`); a pack without them hides the choice.
  const vdRows = $derived(
    vedicData?.data as
      | {
          dasha_systems?: MmRow[];
          year_lengths?: MmRow[];
          varga_sets?: MmRow[];
          varga_tables?: MmRow[];
          ashtakavarga_tables?: MmRow[];
          rule_sets?: MmRow[];
        }
      | undefined,
  );
  const byJdn = (r: MmRow) => String(r.jdn ?? r.id);
  const byId = (r: MmRow) => r.id;
  // The lot sets and the day-or-night rules of the western pack in use (`data.lot_sets`, `data.sect_rules`); a pack without them hides the choice.
  const lotSets = $derived(wd?.lot_sets);
  const sectRules = $derived(wd?.sect_rules);
  // The star sets of the pack in use (`data.star_sets`); a pack without them hides the choice.
  const starSets = $derived(wd?.star_sets);
  const packRows = (rows: readonly MmRow[], current: string) =>
    rowOptions(rows, current, byId, { value: '', label: t('charts.set.packDefaultUnset') });
  // The timing rows of the pack in use (`data.year_lengths`, `data.rulership_sets`); the built-in rows when the pack data did not load.
  const asRow = (r: {
    id: string;
    names: Readonly<Record<string, string>>;
    source: string;
  }): MmRow => ({
    id: r.id,
    name: pickName(r.names) ?? r.id,
    source: r.source,
  });
  const yearLengths = $derived(wd?.year_lengths ?? DEFAULT_WESTERN_TIMING.year_lengths.map(asRow));
  const rulerSets = $derived(wd?.rulership_sets ?? DEFAULT_WESTERN_TIMING.rulerships.map(asRow));

  const masterOptions = $derived([
    unset,
    ...MASTER_SETS.map((v) => ({ value: v as string, label: t(`charts.set.num.masters.${v}`) })),
    ...(numMasters && !(MASTER_SETS as readonly string[]).includes(numMasters)
      ? [{ value: numMasters, label: t('charts.set.schoolGone', { id: numMasters }) }]
      : []),
  ]);

  function toggleBody(id: string) {
    extra = extra.includes(id) ? extra.filter((x) => x !== id) : [...extra, id];
  }

  async function save(form: HTMLFormElement) {
    const overrides: Record<string, number | null> = {};
    orbErrors = {};
    for (const a of shownAspects) {
      const raw = String(orbs[a.id] ?? '').trim(); // a number input binds a number, or null when empty
      if (raw === '') {
        overrides[a.id] = null; // no override: the preset's own orb
        continue;
      }
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n > 30) orbErrors[a.id] = t('charts.set.orbInvalid');
      else overrides[a.id] = n;
    }
    // The target is checked by the schema the server uses (a year, or a real date); it matters only while the switch is on and the field shows.
    const fsTyped = fsTarget.trim();
    const fsTargetOk =
      fsTyped === '' || ChartSettingsInput.safeParse({ feng_shui: { target: fsTyped } }).success;
    fsTargetError = fsOn && !fsTargetOk ? t('charts.set.fsTargetInvalid') : '';
    if (Object.keys(orbErrors).length || fsTargetError) {
      await tick();
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    busy = true;
    error = null;
    const body: ChartSettingsInput = {
      language,
      ziwei: {
        school: zSchool || null,
        algorithm: algorithm || null,
        fix_leap: fromTri(fixLeap),
        true_solar_time: fromTri(trueSolar),
        year_divide: yearDivide || null,
        horoscope_divide: horoscopeDivide || null,
        age_divide: ageDivide || null,
        gender_other_as: genderOther === 'none' ? null : genderOther,
      },
      bazi: {
        school: bSchool || null,
        yun_method: yunMethod || null,
        jie_boundary: jieBoundary || null,
        bazi_true_solar_time: fromTri(baziSolar),
        show_nayin: fromTri(showNayin),
        show_twelve_stages: fromTri(showStages),
      },
      western: {
        house_system: houseSystem,
        zodiac,
        ayanamsa,
        node,
        lilith,
        extra_bodies: extra,
        orb_preset: orbPreset || null,
        minor_aspects: minor,
        lots: lots || null,
        // The lot set and the day-or-night rule count only while the lots are on; off, they are cleared with the switch.
        lot_set: lots ? lotSet || null : null,
        sect_rule: lots ? sectRule || null : null,
        patterns: patterns || null,
        parallels: parallels || null,
        fixed_stars: fixedStars || null,
        // The star set counts only while the fixed stars are on; off, it is cleared with the switch.
        star_set: fixedStars ? starSet || null : null,
        orbs: overrides,
      },
      western_timing: {
        enabled: wtOn,
        solar_arc: wtArc || null,
        progression_year_length: wtYear || null,
        profection_rulers: wtRulers || null,
      },
      mesoamerican: {
        enabled: mmOn,
        school: mmSchool || null,
        correlation: mmCorrelation === '' ? null : Number(mmCorrelation),
        aztec_alignment: mmAlignment || null,
        show_kiche: mmKiche,
        ...(mmGlyph !== glyphSaved && { glyph_set: mmGlyph || null }),
      },
      vedic: {
        enabled: vdOn,
        ayanamsa: vdAyanamsa,
        node: vdNode,
        house_system: vdHouse,
        dasha_system: vdSystem || null,
        dasha_levels: Number(vdLevels),
        year_length: vdYear || null,
        day_begins: vdDay || null,
        school: vdSchool || null,
        // A block's keys are sent while its switch is on, or was on when the form opened (null clears them); a block never turned on sends nothing.
        ...((vdVargas || vdVargasSaved) && {
          vargas: vdVargas || null,
          varga_set: vdVargas ? vdVargaSet || null : null,
          varga_rules: vdVargas ? vdVargaRules || null : null,
        }),
        ...((vdAv || vdAvSaved) && {
          ashtakavarga: vdAv || null,
          ashtakavarga_table: vdAv ? vdAvTable || null : null,
        }),
        ...((vdRuleHeld || vdRuleHeldSaved) && {
          rule_held: vdRuleHeld || null,
          rule_set: vdRuleHeld ? vdRuleSet || null : null,
        }),
      },
      numerology: {
        enabled: numOn,
        school: numSchool || null,
        master_numbers: numMasters || null,
        y_rule: numY || null,
        life_path_method: numLifePath || null,
      },
      gematria: { enabled: gemOn, school: gemSchool || null },
      kp: { enabled: kpOn, node: kpNode, sub_sub: kpSubSub, school: kpSchool || null },
      feng_shui: {
        enabled: fsOn,
        year_boundary: fsBoundary || null,
        school: fsSchool || null,
        // An empty field clears it. A bad one is refused above while the field shows; hidden, it is not sent.
        ...(fsTargetOk && { target: fsTyped || null }),
      },
      human_design: { enabled: hdOn, node: hdNode, school: hdSchool || null },
      hebrew: {
        enabled: heOn,
        school: heSchool || null,
        day_begins: heDayBegins || null,
        angel_dating: heAngelDating || null,
      },
    };
    try {
      await call('PATCH /api/settings/charts', { body });
      glyphSaved = mmGlyph;
      vdVargasSaved = vdVargas;
      vdAvSaved = vdAv;
      vdRuleHeldSaved = vdRuleHeld;
      // The settings document carries the group too: reload it, or a later whole-document save would undo this one.
      await settings.load(true);
      toasts.show(t('charts.set.saved'), { tone: 'success' });
    } catch (e) {
      error = e;
    } finally {
      busy = false;
    }
  }
</script>

{#snippet packLine(pack: MethodSummary | undefined)}
  {#if pack}
    <p class="meta">
      {t('charts.set.packInUse', { name: pack.name, ref: pack.ref })}
      <a href={packsHref}>{t('charts.set.packChoose')}</a>
    </p>
  {/if}
{/snippet}

<SettingsSection id="charts" title={t('charts.set.title')} lead={t('charts.set.lead')} onsave={save} {busy} {error}>
  <fieldset class="group">
    <legend id="charts-language" data-index>{t('charts.lang.setTitle')}</legend>
    <Select
      label={t('charts.lang.setLabel')}
      hint={t('charts.lang.setHint')}
      bind:value={language}
      options={[
        mark('auto', t('charts.lang.auto'), DEFAULTS.language),
        mark('en', 'English', DEFAULTS.language),
        mark('zh-CN', '简体中文', DEFAULTS.language),
        mark('zh-TW', '繁體中文', DEFAULTS.language),
      ]}
    />
  </fieldset>

  <fieldset class="group">
    <legend id="charts-ziwei" data-index>{t('charts.set.ziwei')}</legend>
    {@render packLine(ziweiPack)}
    {#if ziweiPack?.schools?.length}
      <Select
        label={t('charts.set.school')}
        hint={schoolHint(ziweiPack, zSchool)}
        bind:value={zSchool}
        options={schoolOptions(ziweiPack, zSchool)}
      />
      <p class="meta">{t('charts.set.explicitNote')}</p>
    {:else if ziweiPack}
      <p class="meta">{t('charts.set.schoolNone')}</p>
    {/if}
    <Select
      label={t('charts.set.algorithm')}
      hint={t('charts.set.algorithmHint')}
      bind:value={algorithm}
      options={[
        unset,
        mark('default', t('charts.set.algorithm.default'), DEFAULTS.ziwei.algorithm),
        mark('zhongzhou', t('charts.set.algorithm.zhongzhou'), DEFAULTS.ziwei.algorithm),
      ]}
    />
    <Select
      label={t('charts.set.fixLeap')}
      hint={`${t('charts.set.fixLeapHint')} ${onOff(DEFAULTS.ziwei.fix_leap)}`}
      bind:value={fixLeap}
      options={triOptions(DEFAULTS.ziwei.fix_leap)}
    />
    <Select
      label={t('charts.set.trueSolar')}
      hint={`${t('charts.set.trueSolarHint')} ${onOff(DEFAULTS.ziwei.true_solar_time)}`}
      bind:value={trueSolar}
      options={triOptions(DEFAULTS.ziwei.true_solar_time)}
    />
    <Select
      label={t('charts.set.yearDivide')}
      hint={t('charts.set.yearDivideHint')}
      bind:value={yearDivide}
      options={[
        unset,
        mark('normal', t('charts.set.divide.normal'), DEFAULTS.ziwei.year_divide),
        mark('exact', t('charts.set.divide.exact'), DEFAULTS.ziwei.year_divide),
      ]}
    />
    <Select
      label={t('charts.set.horoscopeDivide')}
      hint={t('charts.set.horoscopeDivideHint')}
      bind:value={horoscopeDivide}
      options={[
        unset,
        mark('normal', t('charts.set.divide.normal'), DEFAULTS.ziwei.horoscope_divide),
        mark('exact', t('charts.set.divide.exact'), DEFAULTS.ziwei.horoscope_divide),
      ]}
    />
    <Select
      label={t('charts.set.ageDivide')}
      hint={t('charts.set.ageDivideHint')}
      bind:value={ageDivide}
      options={[
        unset,
        mark('normal', t('charts.set.age.normal'), DEFAULTS.ziwei.age_divide),
        mark('birthday', t('charts.set.age.birthday'), DEFAULTS.ziwei.age_divide),
      ]}
    />
    <Select
      label={t('charts.set.genderOther')}
      hint={t('charts.set.genderOtherHint')}
      bind:value={genderOther}
      options={[
        mark('none', t('charts.set.genderOther.none'), DEFAULTS.ziwei.gender_other_as ?? 'none'),
        mark('female', t('charts.set.genderOther.female'), DEFAULTS.ziwei.gender_other_as ?? 'none'),
        mark('male', t('charts.set.genderOther.male'), DEFAULTS.ziwei.gender_other_as ?? 'none'),
      ]}
    />
    <p class="meta">
      {t('charts.set.lateZi')} <a href="#context">{t('charts.set.lateZiLink')}</a>
    </p>
  </fieldset>

  <fieldset class="group">
    <legend id="charts-bazi" data-index>{t('charts.set.bazi')}</legend>
    {@render packLine(baziPack)}
    {#if baziPack?.schools?.length}
      <Select
        label={t('charts.set.school')}
        hint={schoolHint(baziPack, bSchool)}
        bind:value={bSchool}
        options={schoolOptions(baziPack, bSchool)}
      />
      <p class="meta">{t('charts.set.explicitNote')}</p>
    {:else if baziPack}
      <p class="meta">{t('charts.set.schoolNone')}</p>
    {/if}
    <Select
      label={t('charts.set.yunMethod')}
      hint={t('charts.set.yunMethodHint')}
      bind:value={yunMethod}
      options={[
        unset,
        mark('three_days', t('charts.set.yun.three_days'), DEFAULTS.bazi.yun_method),
        mark('minute', t('charts.set.yun.minute'), DEFAULTS.bazi.yun_method),
      ]}
    />
    <Select
      label={t('charts.set.jieBoundary')}
      hint={t('charts.set.jieBoundaryHint')}
      bind:value={jieBoundary}
      options={[
        unset,
        mark('exact', t('charts.set.jie.exact'), DEFAULTS.bazi.jie_boundary),
        mark('day', t('charts.set.jie.day'), DEFAULTS.bazi.jie_boundary),
      ]}
    />
    <Select
      label={t('charts.set.baziTrueSolar')}
      hint={`${t('charts.set.baziTrueSolarHint')} ${onOff(DEFAULTS.bazi.bazi_true_solar_time)}`}
      bind:value={baziSolar}
      options={triOptions(DEFAULTS.bazi.bazi_true_solar_time)}
    />
    <Select
      label={t('charts.set.showNayin')}
      hint={`${t('charts.set.showNayinHint')} ${onOff(DEFAULTS.bazi.show_nayin)}`}
      bind:value={showNayin}
      options={triOptions(DEFAULTS.bazi.show_nayin)}
    />
    <Select
      label={t('charts.set.showStages')}
      hint={`${t('charts.set.showStagesHint')} ${onOff(DEFAULTS.bazi.show_twelve_stages)}`}
      bind:value={showStages}
      options={triOptions(DEFAULTS.bazi.show_twelve_stages)}
    />
  </fieldset>

  <fieldset class="group">
    <legend id="charts-western" data-index>{t('charts.set.western')}</legend>
    {@render packLine(westPack)}
    <EphemerisStatusView status={ephemeris} />
    <p class="meta">{t('charts.set.houseHint')}</p>
    <Select
      label={t('charts.set.houseSystem')}
      hint={word(`charts.house.${houseSystem}.hint`, '')}
      bind:value={houseSystem}
      options={HOUSE_SYSTEMS.map((v) =>
        mark(v, word(`charts.house.${v}`, v), DEFAULTS.western.house_system),
      )}
    />
    <Select
      label={t('charts.set.zodiac')}
      hint={t(`charts.set.zodiac.${zodiac}.hint`)}
      bind:value={zodiac}
      options={(['tropical', 'sidereal'] as const).map((v) => ({
        ...mark(v, t(`charts.set.zodiac.${v}`), DEFAULTS.western.zodiac),
        disabled: v === 'sidereal' && !swiss && zodiac !== 'sidereal',
      }))}
    />
    {#if !swiss}<p class="meta">{t('charts.set.siderealNeedsSwiss')}</p>{/if}
    {#if zodiac === 'sidereal'}
      <Select
        label={t('charts.set.ayanamsa')}
        hint={t('charts.set.ayanamsaHint')}
        bind:value={ayanamsa}
        options={AYANAMSAS.map((v) =>
          mark(v, word(`charts.ayanamsa.${v}`, v), DEFAULTS.western.ayanamsa),
        )}
      />
    {/if}
    <Select
      label={t('charts.set.node')}
      hint={t('charts.set.nodeHint')}
      bind:value={node}
      options={(['true', 'mean'] as const).map((v) =>
        mark(v, t(`charts.set.node.${v}`), DEFAULTS.western.node),
      )}
    />
    <Select
      label={t('charts.set.lilith')}
      hint={t('charts.set.lilithHint')}
      bind:value={lilith}
      options={(['none', 'mean', 'true'] as const).map((v) =>
        mark(v, t(`charts.set.lilith.${v}`), DEFAULTS.western.lilith),
      )}
    />
    {#if bodies.length}
      <fieldset class="group bodies">
        <legend>{t('charts.set.extraBodies')}</legend>
        <p class="meta">{t('charts.set.extraBodiesHint')}</p>
        {#each bodies as b (b.id)}
          {@const on = extra.includes(b.id)}
          <label class="check">
            <input type="checkbox" checked={on} disabled={!asteroids && !on} onchange={() => toggleBody(b.id)} />
            <span>
              {b.name}{#if !asteroids}{' '}({swiss ? t('charts.set.bodyNeedsFile') : t('charts.set.bodyNeedsSwiss')}){/if}
            </span>
          </label>
        {/each}
      </fieldset>
    {/if}
    <Select
      label={t('charts.set.orbPreset')}
      hint={preset?.description ?? t('charts.set.orbPresetHint')}
      bind:value={orbPreset}
      options={[
        {
          value: '',
          label: preset
            ? t('charts.set.presetDefault', {
                name: presets.find((p) => p.id === defaultPreset)?.name ?? defaultPreset ?? '',
              })
            : t('charts.set.schoolDefaultNone'),
        },
        ...presets.map((p) => ({ value: p.id, label: p.name })),
        ...(orbPreset && !presets.some((p) => p.id === orbPreset)
          ? [{ value: orbPreset, label: t('charts.set.schoolGone', { id: orbPreset }) }]
          : []),
      ]}
    />
    <Switch
      label={t('charts.set.minor')}
      hint={`${t('charts.set.minorHint')} ${onOff(DEFAULTS.western.minor_aspects)}`}
      bind:checked={minor}
    />
    <p class="meta">{byBody ? t('charts.set.orbsByBody') : t('charts.set.orbsHint')}</p>
    <div class="orbs">
      {#each shownAspects as a (a.id)}
        <TextInput
          type="number"
          inputmode="decimal"
          min="0"
          max="30"
          step="0.5"
          disabled={byBody}
          label={t('charts.set.orb', { aspect: capitalized(a.name) })}
          hint={presetOrb(a.id) === undefined
            ? undefined
            : t('charts.set.orbPresetValue', { value: presetOrb(a.id) ?? '' })}
          error={orbErrors[a.id]}
          bind:value={() => orbs[a.id] ?? '', (v) => (orbs[a.id] = v)}
        />
      {/each}
    </div>
    <Switch label={t('charts.set.lots')} hint={t('charts.set.lotsHint')} bind:checked={lots} />
    {#if lots}
      {#if lotSets}
        <Select
          label={t('charts.set.lotSet')}
          hint={rowHint(lotSets, lotSet, 'charts.set.lotSetHint', byId)}
          bind:value={lotSet}
          options={packRows(lotSets, lotSet)}
        />
      {/if}
      {#if sectRules}
        <Select
          label={t('charts.set.sectRule')}
          hint={rowHint(sectRules, sectRule, 'charts.set.sectRuleHint', byId)}
          bind:value={sectRule}
          options={packRows(sectRules, sectRule)}
        />
      {/if}
    {/if}
    <Switch label={t('charts.set.patterns')} hint={t('charts.set.patternsHint')} bind:checked={patterns} />
    <Switch label={t('charts.set.parallels')} hint={t('charts.set.parallelsHint')} bind:checked={parallels} />
    <Switch label={t('charts.set.fixedStars')} hint={t('charts.set.fixedStarsHint')} bind:checked={fixedStars} />
    {#if fixedStars && starSets}
      <Select
        label={t('charts.set.starSet')}
        hint={rowHint(starSets, starSet, 'charts.set.starSetHint', byId)}
        bind:value={starSet}
        options={packRows(starSets, starSet)}
      />
    {/if}
  </fieldset>

  <fieldset class="group">
    <legend id="charts-mesoamerican" data-index>{t('charts.set.mesoamerican')}</legend>
    <Switch label={t('charts.set.mmEnabled')} hint={t('charts.set.mmEnabledHint')} bind:checked={mmOn} />
    {#if mmOn}
      {@render packLine(mmPack)}
      {#if mmPack?.schools?.length}
        <Select
          label={t('charts.set.school')}
          hint={schoolHint(mmPack, mmSchool, 'charts.set.mmSchoolHint')}
          bind:value={mmSchool}
          options={schoolOptions(mmPack, mmSchool)}
        />
        <p class="meta">{t('charts.set.explicitNote')}</p>
      {/if}
      {#if mmCorrelations}
        <Select
          label={t('charts.set.mmCorrelation')}
          hint={rowHint(mmCorrelations, mmCorrelation, 'charts.set.mmCorrelationHint', byJdn)}
          bind:value={mmCorrelation}
          options={rowOptions(mmCorrelations, mmCorrelation, byJdn)}
        />
      {/if}
      {#if mmAlignments}
        <Select
          label={t('charts.set.mmAlignment')}
          hint={rowHint(mmAlignments, mmAlignment, 'charts.set.mmAlignmentHint', byId)}
          bind:value={mmAlignment}
          options={rowOptions(mmAlignments, mmAlignment, byId)}
        />
      {/if}
      <div class="kiche">
        <label class="check">
          <input type="checkbox" bind:checked={mmKiche} aria-describedby="mm-kiche-hint" />
          <span>{t('charts.set.mmKiche')}</span>
        </label>
        <p class="meta" id="mm-kiche-hint">{t('charts.set.mmKicheHint')}</p>
      </div>
      <Select
        label={t('charts.set.mmGlyphs')}
        hint={t('charts.set.mmGlyphsHint')}
        bind:value={mmGlyph}
        options={glyphOptions}
      />
      <GlyphUpload />
    {/if}
  </fieldset>

  <!-- Before Numerology, so Numerology, Gematria, Feng Shui, Vedic, Human Design, the Hebrew date and the Western timing keep the last seven places of the form. -->
  <fieldset class="group">
    <legend id="charts-kp" data-index>{t('charts.set.kp')}</legend>
    <Switch label={t('charts.set.kpEnabled')} hint={t('charts.set.kpEnabledHint')} bind:checked={kpOn} />
    {#if kpOn}
      {@render packLine(kpPack)}
      {#if kpPack?.schools?.length}
        <Select
          label={t('charts.set.school')}
          hint={schoolHint(kpPack, kpSchool, 'charts.set.kpSchoolHint')}
          bind:value={kpSchool}
          options={schoolOptions(kpPack, kpSchool)}
        />
        <p class="meta">{t('charts.set.explicitNote')}</p>
      {/if}
      <p class="meta">{t('charts.set.kpFixed')}</p>
      <Select
        label={t('charts.set.kpNode')}
        hint={t('charts.set.kpNodeHint')}
        bind:value={kpNode}
        options={(['true', 'mean'] as const).map((v) =>
          mark(v, t(`charts.set.node.${v}`), DEFAULTS.kp.node),
        )}
      />
      <Switch label={t('charts.set.kpSubSub')} hint={t('charts.set.kpSubSubHint')} bind:checked={kpSubSub} />
    {/if}
  </fieldset>

  <!-- Before Feng Shui, so Feng Shui, Vedic, Human Design, the Hebrew date and the Western timing keep the last five places of the form. -->
  <fieldset class="group">
    <legend id="charts-numerology" data-index>{t('charts.set.numerology')}</legend>
    <Switch label={t('charts.set.numEnabled')} hint={t('charts.set.numEnabledHint')} bind:checked={numOn} />
    {#if numOn}
      {@render packLine(numPack)}
      {#if numPack?.schools?.length}
        <Select
          label={t('charts.set.school')}
          hint={schoolHint(numPack, numSchool, 'charts.set.numSchoolHint')}
          bind:value={numSchool}
          options={schoolOptions(numPack, numSchool)}
        />
        <p class="meta">{t('charts.set.explicitNote')}</p>
      {/if}
      <Select
        label={t('charts.set.numMasters')}
        hint={t('charts.set.numMastersHint')}
        bind:value={numMasters}
        options={masterOptions}
      />
      <Select
        label={t('charts.set.numY')}
        hint={t('charts.set.numYHint')}
        bind:value={numY}
        options={[
          unset,
          ...(['consonant', 'vowel'] as const).map((v) =>
            mark(v, t(`charts.set.num.y.${v}`), 'consonant'),
          ),
        ]}
      />
      <Select
        label={t('charts.set.numLifePath')}
        hint={t('charts.set.numLifePathHint')}
        bind:value={numLifePath}
        options={[
          unset,
          ...(['reduce-parts', 'sum-digits'] as const).map((v) =>
            mark(v, t(`charts.set.num.lp.${v}`), 'reduce-parts'),
          ),
        ]}
      />
    {/if}
  </fieldset>

  <fieldset class="group">
    <legend id="charts-gematria" data-index>{t('charts.set.gematria')}</legend>
    <Switch label={t('charts.set.gemEnabled')} hint={t('charts.set.gemEnabledHint')} bind:checked={gemOn} />
    {#if gemOn}
      {@render packLine(gemPack)}
      {#if gemPack?.schools?.length}
        <Select
          label={t('charts.set.school')}
          hint={schoolHint(gemPack, gemSchool, 'charts.set.gemSchoolHint')}
          bind:value={gemSchool}
          options={schoolOptions(gemPack, gemSchool)}
        />
      {/if}
    {/if}
  </fieldset>

  <!-- Before Vedic, so Vedic, Human Design, the Hebrew date and the Western timing keep the last four places of the form. -->
  <fieldset class="group">
    <legend id="charts-feng-shui" data-index>{t('charts.set.fengShui')}</legend>
    <Switch label={t('charts.set.fsEnabled')} hint={t('charts.set.fsEnabledHint')} bind:checked={fsOn} />
    {#if fsOn}
      {@render packLine(fsPack)}
      {#if fsPack?.schools?.length}
        <Select
          label={t('charts.set.school')}
          hint={schoolHint(fsPack, fsSchool, 'charts.set.fsSchoolHint')}
          bind:value={fsSchool}
          options={schoolOptions(fsPack, fsSchool)}
        />
        <p class="meta">{t('charts.set.explicitNote')}</p>
      {/if}
      <Select
        label={t('charts.set.fsYearBoundary')}
        hint={t('charts.set.fsYearBoundaryHint')}
        bind:value={fsBoundary}
        options={[
          unset,
          ...(['lichun', 'lunar_new_year'] as const).map((v) =>
            mark(v, t(`charts.set.fs.${v}`), 'lichun'),
          ),
        ]}
      />
      <!-- No placeholder: a suggested year would be a default. The two shapes are in the hint. -->
      <TextInput
        label={t('charts.set.fsTarget')}
        hint={t('charts.set.fsTargetHint')}
        error={fsTargetError || undefined}
        optional
        autocomplete="off"
        spellcheck={false}
        bind:value={fsTarget}
      />
    {/if}
  </fieldset>

  <!-- Before Human Design, so Human Design, the Hebrew date and the Western timing keep their places at the end of the form. -->
  <fieldset class="group">
    <legend id="charts-vedic" data-index>{t('charts.set.vedic')}</legend>
    <Switch label={t('charts.set.vdEnabled')} hint={t('charts.set.vdEnabledHint')} bind:checked={vdOn} />
    {#if vdOn}
      {@render packLine(vdPack)}
      {#if vdPack?.schools?.length}
        <Select
          label={t('charts.set.school')}
          hint={schoolHint(vdPack, vdSchool, 'charts.set.vdSchoolHint')}
          bind:value={vdSchool}
          options={schoolOptions(vdPack, vdSchool)}
        />
        <p class="meta">{t('charts.set.explicitNote')}</p>
      {/if}
      <Select
        label={t('charts.set.vdAyanamsa')}
        hint={t('charts.set.vdAyanamsaHint')}
        bind:value={vdAyanamsa}
        options={AYANAMSAS.map((v) =>
          mark(v, word(`charts.ayanamsa.${v}`, v), DEFAULTS.vedic.ayanamsa),
        )}
      />
      <Select
        label={t('charts.set.vdNode')}
        hint={t('charts.set.vdNodeHint')}
        bind:value={vdNode}
        options={(['true', 'mean'] as const).map((v) =>
          mark(v, t(`charts.set.node.${v}`), DEFAULTS.vedic.node),
        )}
      />
      <Select
        label={t('charts.set.vdHouse')}
        hint={t('charts.set.vdHouseHint')}
        bind:value={vdHouse}
        options={(['whole-sign', 'equal'] as const).map((v) =>
          mark(v, word(`charts.house.${v}`, v), DEFAULTS.vedic.house_system),
        )}
      />
      {#if vdRows?.dasha_systems}
        <Select
          label={t('charts.set.vdDashaSystem')}
          hint={rowHint(vdRows.dasha_systems, vdSystem, 'charts.set.vdDashaSystemHint', byId)}
          bind:value={vdSystem}
          options={rowOptions(vdRows.dasha_systems, vdSystem, byId)}
        />
      {/if}
      <Select
        label={t('charts.set.vdDashaLevels')}
        hint={t('charts.set.vdDashaLevelsHint')}
        bind:value={vdLevels}
        options={([1, 2, 3, 4, 5] as const).map((n) =>
          mark(
            String(n),
            n > 3 ? t('charts.set.vdLevelRare', { n: String(n) }) : String(n),
            String(DEFAULTS.vedic.dasha_levels),
          ),
        )}
      />
      {#if vdRows?.year_lengths}
        <Select
          label={t('charts.set.vdYearLength')}
          hint={rowHint(vdRows.year_lengths, vdYear, 'charts.set.vdYearLengthHint', byId)}
          bind:value={vdYear}
          options={packRows(vdRows.year_lengths, vdYear)}
        />
      {/if}
      <Select
        label={t('charts.set.vdDayBegins')}
        hint={t('charts.set.vdDayBeginsHint')}
        bind:value={vdDay}
        options={[
          unset,
          ...(['sunrise', 'midnight'] as const).map((v) => mark(v, t(`charts.set.vd.${v}`), 'sunrise')),
        ]}
      />
      <Switch label={t('charts.set.vdVargas')} hint={t('charts.set.vdVargasHint')} bind:checked={vdVargas} />
      {#if vdVargas}
        {#if vdRows?.varga_sets}
          <Select
            label={t('charts.set.vdVargaSet')}
            hint={rowHint(vdRows.varga_sets, vdVargaSet, 'charts.set.vdVargaSetHint', byId)}
            bind:value={vdVargaSet}
            options={packRows(vdRows.varga_sets, vdVargaSet)}
          />
        {/if}
        {#if vdRows?.varga_tables}
          <Select
            label={t('charts.set.vdVargaRules')}
            hint={rowHint(vdRows.varga_tables, vdVargaRules, 'charts.set.vdVargaRulesHint', byId)}
            bind:value={vdVargaRules}
            options={packRows(vdRows.varga_tables, vdVargaRules)}
          />
        {/if}
      {/if}
      <Switch label={t('charts.set.vdAshtakavarga')} hint={t('charts.set.vdAshtakavargaHint')} bind:checked={vdAv} />
      {#if vdAv && vdRows?.ashtakavarga_tables}
        <Select
          label={t('charts.set.vdAshtakavargaTable')}
          hint={rowHint(vdRows.ashtakavarga_tables, vdAvTable, 'charts.set.vdAshtakavargaTableHint', byId)}
          bind:value={vdAvTable}
          options={packRows(vdRows.ashtakavarga_tables, vdAvTable)}
        />
      {/if}
      <Switch label={t('charts.set.vdRuleHeld')} hint={t('charts.set.vdRuleHeldHint')} bind:checked={vdRuleHeld} />
      {#if vdRuleHeld && vdRows?.rule_sets}
        <Select
          label={t('charts.set.vdRuleSet')}
          hint={rowHint(vdRows.rule_sets, vdRuleSet, 'charts.set.vdRuleSetHint', byId)}
          bind:value={vdRuleSet}
          options={packRows(vdRows.rule_sets, vdRuleSet)}
        />
      {/if}
    {/if}
  </fieldset>

  <!-- Before the Hebrew date, so the Hebrew date and the Western timing keep their places at the end of the form. -->
  <fieldset class="group">
    <legend id="charts-human-design" data-index>{t('charts.set.humanDesign')}</legend>
    <Switch label={t('charts.set.hdEnabled')} hint={t('charts.set.hdEnabledHint')} bind:checked={hdOn} />
    {#if hdOn}
      {@render packLine(hdPack)}
      {#if hdPack?.schools?.length}
        <Select
          label={t('charts.set.school')}
          hint={schoolHint(hdPack, hdSchool, 'charts.set.hdSchoolHint')}
          bind:value={hdSchool}
          options={schoolOptions(hdPack, hdSchool)}
        />
        <p class="meta">{t('charts.set.explicitNote')}</p>
      {/if}
      <Select
        label={t('charts.set.hdNode')}
        hint={t('charts.set.hdNodeHint')}
        bind:value={hdNode}
        options={(['true', 'mean'] as const).map((v) =>
          mark(v, t(`charts.set.node.${v}`), DEFAULTS.human_design.node),
        )}
      />
    {/if}
  </fieldset>

  <fieldset class="group">
    <legend id="charts-hebrew" data-index>{t('charts.set.hebrew')}</legend>
    <Switch label={t('charts.set.heEnabled')} hint={t('charts.set.heEnabledHint')} bind:checked={heOn} />
    {#if heOn}
      {@render packLine(hePack)}
      {#if hePack?.schools?.length}
        <Select
          label={t('charts.set.school')}
          hint={schoolHint(hePack, heSchool, 'charts.set.heSchoolHint')}
          bind:value={heSchool}
          options={schoolOptions(hePack, heSchool)}
        />
        <p class="meta">{t('charts.set.explicitNote')}</p>
      {/if}
      <Select
        label={t('charts.set.heDayBegins')}
        hint={t('charts.set.heDayBeginsHint')}
        bind:value={heDayBegins}
        options={[
          unset,
          ...HEBREW_DAY_BEGINS.map((v) => mark(v, t(`charts.set.he.${v}`), 'midnight')),
        ]}
      />
      <Select
        label={t('charts.set.heAngelDating')}
        hint={t('charts.set.heAngelDatingHint')}
        bind:value={heAngelDating}
        options={[
          unset,
          ...HEBREW_ANGEL_DATING.map((v) => mark(v, t(`charts.set.he.${v}`), 'none')),
        ]}
      />
    {/if}
  </fieldset>

  <fieldset class="group">
    <legend id="charts-western-timing" data-index>{t('charts.set.westernTiming')}</legend>
    <Switch label={t('charts.set.wtEnabled')} hint={t('charts.set.wtEnabledHint')} bind:checked={wtOn} />
    {#if wtOn}
      {@render packLine(westPack)}
      <Select
        label={t('charts.set.wtSolarArc')}
        hint={t('charts.set.wtSolarArcHint')}
        bind:value={wtArc}
        options={[
          { value: '', label: t('charts.set.wtUnset') },
          mark('true', t('charts.set.wt.true'), 'true'),
          mark('naibod', t('charts.set.wt.naibod'), 'true'),
        ]}
      />
      <Select
        label={t('charts.set.wtYearLength')}
        hint={rowHint(yearLengths, wtYear, 'charts.set.wtYearLengthHint', byId)}
        bind:value={wtYear}
        options={packRows(yearLengths, wtYear)}
      />
      <Select
        label={t('charts.set.wtRulers')}
        hint={rowHint(rulerSets, wtRulers, 'charts.set.wtRulersHint', byId)}
        bind:value={wtRulers}
        options={packRows(rulerSets, wtRulers)}
      />
    {/if}
  </fieldset>
</SettingsSection>

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--sp-2);
    font-weight: var(--fw-medium);
  }
  .bodies {
    gap: var(--sp-2);
  }
  .check {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: var(--tap);
  }
  .check input {
    width: 1.25rem;
    height: 1.25rem;
    flex: none;
  }
  .kiche {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  .orbs {
    display: grid;
    gap: var(--sp-3);
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
  }
</style>
