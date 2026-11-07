// Guide pack semantics (SPEC §6.10, Appendix A.12 to A.14): what the schemas cannot say. Errors block the install;
// warnings do not. Target checks need the installed packs (`ctx.installed`); without them they are skipped.
import satisfies from 'semver/functions/satisfies.js';
import validRange from 'semver/ranges/valid.js';
import { type MarkdownFindingKind, markdownFindings } from '../guides/markdown.js';
import { P2_CATEGORY_TEXT, p2Findings } from '../guides/p2.js';
import { unknownKeyHint } from './check-deck.js';
import { type Known, positionKeys } from './check-overlay.js';
import type { PackIssueCode } from './issues.js';
import {
  checkSchema,
  type Doc,
  duplicates,
  esc,
  has,
  type Run,
  readYaml,
  report,
  reportAt,
} from './run.js';
import type {
  GuideBackgroundFile,
  GuideEntry,
  GuideManifest,
  GuideTermsFile,
  LoadedGuide,
} from './types.js';

type PackTargetKind = 'deck' | 'spread' | 'method';

/** A file in a locale the guide lists may be partial in this one only (SPEC §6.10, locale parity). */
const PARTIAL_LOCALE = 'zh-TW';
const RESERVED = ['lessons', 'sandbox'];

const MARKDOWN_CODE: Record<MarkdownFindingKind, PackIssueCode> = {
  html: 'GUIDE_MARKDOWN_HTML',
  unsupported: 'GUIDE_MARKDOWN_UNSUPPORTED',
  'link-scheme': 'GUIDE_LINK_SCHEME',
  'link-http': 'GUIDE_LINK_HTTP',
};
const MARKDOWN_HINT: Record<MarkdownFindingKind, string> = {
  html: 'Write plain Markdown; a bare URL is plain text, and a link is `[text](https://...)`.',
  unsupported:
    'A body has paragraphs, *emphasis*, **strong**, lists, > quotes and links, nothing else.',
  'link-scheme': 'Use an `https://` address.',
  'link-http': 'Use the `https://` address of the page.',
};

/** The pack a background target is about; a `term` target is about the guide itself. */
function packOf(t: GuideEntry['target']): { kind: PackTargetKind; id: string } | undefined {
  switch (t.kind) {
    case 'deck':
      return { kind: 'deck', id: t.id };
    case 'card':
      return { kind: 'deck', id: t.deck };
    case 'spread':
      return { kind: 'spread', id: t.id };
    case 'position':
      return { kind: 'spread', id: t.spread };
    case 'method':
      return { kind: 'method', id: t.id };
    default:
      return undefined;
  }
}

export function checkGuide(
  run: Run,
  doc: Doc<GuideManifest>,
  base: string,
  known: Known,
): LoadedGuide {
  const guide = doc.value;
  const loaded: LoadedGuide = {
    kind: 'guide',
    path: doc.path,
    base,
    manifest: guide,
    terms: [],
    background: [],
  };
  const namespaces = guide.namespaces ?? [guide.scope];
  const under = (...parts: string[]) => (base ? `${base}/${parts.join('/')}` : parts.join('/'));

  // Files for locales the manifest does not list, and the reserved folders.
  for (const dir of ['terms', 'background']) {
    for (const path of run.files.keys()) {
      if (!path.startsWith(`${under(dir)}/`)) continue;
      const locale = /^([^/]+)\.yaml$/.exec(path.slice(under(dir).length + 1))?.[1];
      if (locale === undefined || guide.locales.includes(locale)) continue;
      run.used.add(path);
      report(
        run,
        'GUIDE_LOCALE_UNLISTED',
        `\`${path}\` is a ${dir} file for \`${locale}\`, which \`locales\` does not list.`,
        { file: path, hint: `Add \`${locale}\` to \`locales\` in guide.yaml, or remove the file.` },
      );
    }
  }
  for (const folder of RESERVED) {
    const prefix = `${under(folder)}/`;
    for (const path of run.files.keys()) {
      if (!path.startsWith(prefix)) continue;
      run.used.add(path);
      report(
        run,
        'GUIDE_RESERVED_FOLDER',
        `\`${path}\` is in \`${folder}/\`, which this version ignores.`,
        {
          file: path,
          hint: 'The folder is reserved for the lessons and sample people of a later milestone.',
        },
      );
    }
  }

  // Per locale: the terms file, then the background file (its `term` targets need the terms of the same locale).
  const termIds = new Map<string, ReadonlySet<string> | null>();
  const entryIds = new Map<string, ReadonlySet<string>>();
  const keyWarned = new Set<string>();
  /** Listed locales with no file at all: reported once as FILE_MISSING, so not again as a parity gap. */
  const fileless = new Set<string>();

  guide.locales.forEach((locale, li) => {
    const tPath = under('terms', `${locale}.yaml`);
    const bPath = under('background', `${locale}.yaml`);
    if (!has(run, tPath) && !has(run, bPath)) {
      fileless.add(locale);
      reportAt(
        run,
        doc,
        `/locales/${li}`,
        'FILE_MISSING',
        `\`${locale}\` is listed in \`locales\` but neither \`terms/${locale}.yaml\` nor \`background/${locale}.yaml\` exists.`,
        'Add the file, or take the locale out of the list.',
      );
    }
    if (has(run, tPath)) termIds.set(locale, readTerms(tPath, locale));
    if (has(run, bPath)) readBackground(bPath, locale);
  });

  function lint(
    file: Doc,
    locale: string,
    pointer: string,
    label: string,
    text: string | undefined,
  ) {
    if (!text) return;
    for (const f of p2Findings(text, locale))
      reportAt(
        run,
        file,
        pointer,
        'GUIDE_P2_LINT',
        `${label} ${P2_CATEGORY_TEXT[f.category]}: "${f.word}".`,
        'A guide says what a word is or where a thing comes from, never what it means for the reader (SPEC §6.10). Rephrase it; a meaning belongs in a deck.',
      );
  }

  function markdown(file: Doc, pointer: string, label: string, text: string | undefined) {
    if (!text) return;
    for (const f of markdownFindings(text))
      reportAt(
        run,
        file,
        pointer,
        MARKDOWN_CODE[f.kind],
        `${label}: ${f.message}.`,
        MARKDOWN_HINT[f.kind],
      );
  }

  /** The file names this guide and the locale of its file name. */
  function identity(file: Doc, value: { guide: string; locale: string }, locale: string): void {
    if (value.guide !== guide.id)
      reportAt(
        run,
        file,
        '/guide',
        'GUIDE_ID_MISMATCH',
        `\`guide: ${value.guide}\` but guide.yaml says \`id: ${guide.id}\`.`,
        `Use \`guide: ${guide.id}\`.`,
      );
    if (value.locale !== locale)
      reportAt(
        run,
        file,
        '/locale',
        'GUIDE_LOCALE_MISMATCH',
        `\`locale: ${value.locale}\` in the file for \`${locale}\`.`,
        `Use \`locale: ${locale}\`.`,
      );
  }

  function readTerms(path: string, locale: string): ReadonlySet<string> | null {
    const file = readYaml(run, path);
    if (!file || !checkSchema<GuideTermsFile>(run, 'guideterms', file)) return null;
    const tf = file.value;
    identity(file, tf, locale);
    loaded.terms.push(tf);
    const ids = new Set(Object.keys(tf.terms));
    for (const [id, t] of Object.entries(tf.terms)) {
      const at = `/terms/${esc(id)}`;
      const ns = id.slice(0, id.indexOf(':'));
      if (!namespaces.includes(ns))
        reportAt(
          run,
          file,
          at,
          'GUIDE_NAMESPACE_UNLISTED',
          `Term \`${id}\` is in the namespace \`${ns}\`, which this guide does not define (${namespaces.map((n) => `\`${n}\``).join(', ')}).`,
          'List the namespace in `namespaces` in guide.yaml, or use an id of a listed one.',
        );
      t.see?.forEach((s, j) => {
        if (!ids.has(s))
          reportAt(
            run,
            file,
            `${at}/see/${j}`,
            'GUIDE_SEE_UNRESOLVED',
            `Term \`${id}\` points to \`${s}\`, which this file does not define.`,
            'A `see` id is a term of the same file.',
          );
      });
      const label = `Term \`${id}\``;
      markdown(file, `${at}/body`, label, t.body);
      lint(file, locale, `${at}/term`, `${label}, its \`term\`,`, t.term);
      lint(file, locale, `${at}/short`, `${label}, its \`short\`,`, t.short);
      lint(file, locale, `${at}/body`, `${label}, its \`body\`,`, t.body);
    }
    return ids;
  }

  function checkTarget(file: Doc, at: string, e: GuideEntry, locale: string): void {
    const t = e.target;
    if (t.kind === 'term') {
      const ids = termIds.get(locale);
      // null: the terms file is there but invalid, which is reported on its own.
      if (ids === null || ids?.has(t.id)) return;
      reportAt(
        run,
        file,
        `${at}/target/id`,
        'GUIDE_TERM_TARGET_UNRESOLVED',
        `Entry \`${e.id}\` is about the term \`${t.id}\`, which \`terms/${locale}.yaml\` ${ids ? 'does not define' : 'does not have (the file is missing)'}.`,
        'A `term` target is a term of the terms file of the same locale.',
      );
      return;
    }
    const pack = packOf(t);
    if (!pack) return;
    if (!(guide.targets ?? []).some((x) => x.kind === pack.kind && x.id === pack.id))
      reportAt(
        run,
        file,
        `${at}/target`,
        'GUIDE_TARGET_UNLISTED',
        `Entry \`${e.id}\` is about the ${pack.kind} \`${pack.id}\`, which \`targets\` does not list.`,
        `Add \`{ kind: ${pack.kind}, id: ${pack.id} }\` to \`targets\` in guide.yaml.`,
      );
    const range = (guide.targets ?? []).find(
      (x) => x.kind === pack.kind && x.id === pack.id,
    )?.range;
    const inRange = (m: { version: string }) =>
      range === undefined || validRange(range) === null || satisfies(m.version, range);
    if (t.kind === 'card') {
      const decks = known.decks.filter((d) => d.id === t.deck && inRange(d));
      const key = `card:${t.deck}/${t.key}`;
      if (
        decks.length > 0 &&
        !decks.some((d) => d.cards.some((c) => c.key === t.key)) &&
        !keyWarned.has(key)
      ) {
        keyWarned.add(key);
        reportAt(
          run,
          file,
          `${at}/target/key`,
          'GUIDE_TARGET_KEY_UNKNOWN',
          `Deck \`${t.deck}\` has no card \`${t.key}\`; this entry is never shown.`,
          unknownKeyHint(
            t.key,
            new Map(decks.flatMap((d) => d.cards.map((c) => [c.key, c] as const))),
          ),
        );
      }
    }
    if (t.kind === 'position') {
      const sets = known.spreads.filter((s) => s.id === t.spread && inRange(s)).map(positionKeys);
      const key = `position:${t.spread}/${t.key}`;
      if (sets.length > 0 && sets.every((s) => s && !s.has(t.key)) && !keyWarned.has(key)) {
        keyWarned.add(key);
        reportAt(
          run,
          file,
          `${at}/target/key`,
          'GUIDE_TARGET_KEY_UNKNOWN',
          `Spread \`${t.spread}\` has no position \`${t.key}\`; this entry is never shown.`,
        );
      }
    }
  }

  function readBackground(path: string, locale: string): void {
    const file = readYaml(run, path);
    if (!file || !checkSchema<GuideBackgroundFile>(run, 'guidebackground', file)) return;
    const bf = file.value;
    identity(file, bf, locale);
    loaded.background.push(bf);
    entryIds.set(locale, new Set(bf.entries.map((e) => e.id)));
    for (const [id, idx] of duplicates(bf.entries, (e) => e.id))
      for (const i of idx.slice(1))
        reportAt(
          run,
          file,
          `/entries/${i}/id`,
          'GUIDE_ENTRY_ID_DUPLICATE',
          `Entry id \`${id}\` is used ${idx.length} times.`,
          'Entry ids are matched between locales, so each needs its own.',
        );
    bf.entries.forEach((e, i) => {
      const at = `/entries/${i}`;
      checkTarget(file, at, e, locale);
      const label = `Entry \`${e.id}\``;
      markdown(file, `${at}/body`, label, e.body);
      lint(file, locale, `${at}/title`, `${label}, its \`title\`,`, e.title);
      lint(file, locale, `${at}/body`, `${label}, its \`body\`,`, e.body);
    });
  }

  // Locale parity: an id in one locale and missing in another (a zh-TW file may be partial).
  const parity = (
    what: 'terms' | 'background',
    byLocale: ReadonlyMap<string, ReadonlySet<string> | null>,
  ) => {
    const present = [...byLocale].filter((e): e is [string, ReadonlySet<string>] => e[1] !== null);
    if (present.length === 0) return;
    const all = new Set(present.flatMap(([, ids]) => [...ids]));
    for (const locale of guide.locales) {
      if (locale === PARTIAL_LOCALE || fileless.has(locale) || byLocale.get(locale) === null)
        continue;
      const missing = [...all].filter((id) => !byLocale.get(locale)?.has(id));
      if (missing.length === 0) continue;
      const shown = missing.slice(0, 5).map((id) => `\`${id}\``);
      report(
        run,
        'GUIDE_LOCALE_PARITY',
        `${what}/${locale}.yaml lacks ${missing.length} ${what === 'terms' ? 'term' : 'entry'} id${missing.length === 1 ? '' : 's'} that another locale has: ${shown.join(', ')}${missing.length > 5 ? ', ...' : ''}.`,
        {
          file: under(what, `${locale}.yaml`),
          hint: 'A reader of this language falls back to another one for them.',
        },
      );
    }
  };
  parity('terms', termIds);
  parity('background', entryIds);

  // `targets`: ranges, installed packs, and the namespaces shared with a guide of another scope.
  guide.targets?.forEach((t, i) => {
    if (t.range !== undefined && validRange(t.range) === null) {
      reportAt(
        run,
        doc,
        `/targets/${i}/range`,
        'RANGE_INVALID',
        `\`${t.range}\` is not a semver range.`,
        'e.g. `"^1.0.0"`.',
      );
      return;
    }
    const pool =
      t.kind === 'deck' ? known.decks : t.kind === 'spread' ? known.spreads : known.methods;
    const same = pool.filter((m) => m.id === t.id);
    if (same.length === 0) {
      if (known.complete)
        reportAt(
          run,
          doc,
          `/targets/${i}`,
          'GUIDE_TARGET_DORMANT',
          `The ${t.kind} \`${t.id}\` is not installed; the guide stays dormant for it until it is.`,
        );
    } else if (t.range !== undefined && !same.some((m) => satisfies(m.version, t.range as string)))
      reportAt(
        run,
        doc,
        `/targets/${i}/range`,
        'GUIDE_TARGET_RANGE',
        `The ${t.kind} \`${t.id}\` is installed (${same.map((m) => m.version).join(', ')}) but no version matches \`${t.range}\`; the guide stays dormant for it.`,
      );
  });
  const clash = known.guides.filter(
    (g) =>
      g.id !== guide.id &&
      g.scope !== guide.scope &&
      (g.namespaces ?? [g.scope]).some((n) => namespaces.includes(n)),
  );
  if (clash.length > 0)
    reportAt(
      run,
      doc,
      '/namespaces',
      'GUIDE_NAMESPACE_SHARED',
      `The namespace${namespaces.length === 1 ? '' : 's'} of this guide ${namespaces.length === 1 ? 'is' : 'are'} also listed by ${clash.map((g) => `\`${g.id}\` (scope \`${g.scope}\`)`).join(', ')}; the built-in guide wins.`,
    );
  return loaded;
}
