// Deck pack semantics (SPEC §6.2, §6.3, §6.8) and its meanings files and images.
import lt from 'semver/functions/lt.js';
import major from 'semver/functions/major.js';
import valid from 'semver/functions/valid.js';
import { orientationKeys, orientationModelFor } from '../orientation/orientation.js';
import { canonicalExample, isValidCanonicalKey } from './canonical.js';
import { orientationModelIssues } from './check-orientation.js';
import { packFileKind } from './files.js';
import {
  checkSchema,
  type Doc,
  duplicates,
  esc,
  has,
  missingHint,
  plural,
  type Run,
  readJson,
  readYaml,
  report,
  reportAt,
  resolveRef,
} from './run.js';
import type {
  AtlasRect,
  CardMeaning,
  DeckCard,
  DeckManifest,
  LoadedDeck,
  MeaningsFile,
} from './types.js';

export function checkDeck(
  run: Run,
  doc: Doc<DeckManifest>,
  base: string,
  known: readonly DeckManifest[],
): LoadedDeck {
  const deck = doc.value;
  const cards = deck.cards;
  checkUpgrade(run, doc, known);

  for (const [key, idx] of duplicates(cards, (c) => c.key)) {
    for (const i of idx.slice(1)) {
      reportAt(
        run,
        doc,
        `/cards/${i}/key`,
        'CARD_KEY_DUPLICATE',
        `Card key \`${key}\` is used by ${plural(idx.length, 'card')} (entries ${idx.join(', ')}).`,
        'Card keys must be unique within a deck.',
      );
    }
  }

  const system = deck.canonical_system ?? deck.system;
  cards.forEach((c, i) => {
    if (c.canonical !== undefined && !isValidCanonicalKey(system, c.canonical)) {
      const example = canonicalExample(system);
      const hint =
        system === 'oracle'
          ? 'Oracle decks have no canonical keys unless the deck declares `canonical_system`.'
          : example
            ? `Valid ${system} keys look like ${example} (SPEC §5.5).`
            : `Keys for \`${system}\` must start with \`${system}:\`.`;
      reportAt(
        run,
        doc,
        `/cards/${i}/canonical`,
        'CANONICAL_INVALID',
        `\`${c.canonical}\` is not a valid canonical key for \`${system}\`.`,
        hint,
      );
    }
  });
  for (const [canonical, idx] of duplicates(
    cards.filter((c) => c.canonical),
    (c) => c.canonical ?? '',
  )) {
    reportAt(
      run,
      doc,
      '/cards',
      'CANONICAL_DUPLICATE',
      `${plural(idx.length, 'card')} share the canonical key \`${canonical}\`.`,
    );
  }

  checkStructure(run, doc);

  modelIssues(run, doc, '', deck.orientation_model);
  cards.forEach((c, i) => {
    if (c.orientation_model) modelIssues(run, doc, `/cards/${i}`, c.orientation_model);
  });

  if (deck.default_locale !== undefined && !deck.locales.includes(deck.default_locale)) {
    reportAt(
      run,
      doc,
      '/default_locale',
      'DEFAULT_LOCALE_UNLISTED',
      `\`default_locale: ${deck.default_locale}\` is not in \`locales\`.`,
      'Add it to `locales` or pick one of them.',
    );
  }

  const loaded: LoadedDeck = {
    kind: 'deck',
    path: doc.path,
    base,
    manifest: deck,
    meanings: loadMeanings(run, doc, base),
    images: {},
  };
  checkImages(run, doc, base, loaded);
  return loaded;
}

// SPEC §6.8: minor and patch releases keep card keys stable; readings pin `id@version`, so a removed
// key is not data loss, but every past reading using it shows a "key missing" badge.
function checkUpgrade(run: Run, doc: Doc<DeckManifest>, known: readonly DeckManifest[]) {
  const deck = doc.value;
  const keys = new Set(deck.cards.map((c) => c.key));
  for (const old of known) {
    if (old.id !== deck.id || !valid(old.version) || !valid(deck.version)) continue;
    if (major(old.version) !== major(deck.version) || !lt(old.version, deck.version)) continue;
    const removed = old.cards.filter((c) => !keys.has(c.key)).map((c) => `\`${c.key}\``);
    if (removed.length === 0) continue;
    reportAt(
      run,
      doc,
      '/cards',
      'CARD_KEY_REMOVED',
      `Cards removed since installed ${deck.id}@${old.version}: ${removed.join(', ')}.`,
      'Minor and patch releases keep card keys; bump the major version, or keep the cards. Past readings show the key as missing.',
    );
  }
}

function modelIssues(run: Run, doc: Doc, prefix: string, model: DeckManifest['orientation_model']) {
  for (const i of orientationModelIssues(model)) {
    const pointer = `${prefix}/orientation_model${i.pointer ?? ''}`;
    reportAt(run, doc, pointer, i.code, i.message, i.hint);
  }
}

function checkStructure(run: Run, doc: Doc<DeckManifest>) {
  const { structure, cards } = doc.value;
  const extras = structure.extras ?? [];
  const keys = new Set(cards.map((c) => c.key));
  extras.forEach((k, i) => {
    if (!keys.has(k))
      reportAt(
        run,
        doc,
        `/structure/extras/${i}`,
        'STRUCTURE_EXTRA_UNKNOWN',
        `\`structure.extras\` lists \`${k}\`, which is not a card key.`,
      );
  });
  const standard = cards.filter((c) => !extras.includes(c.key)).length;
  if (structure.type === 'tarot-78' && standard !== 78) {
    reportAt(
      run,
      doc,
      '/cards',
      'TAROT78_COUNT',
      `A \`tarot-78\` deck needs exactly 78 cards besides \`structure.extras\`; this one has ${standard}.`,
      standard < 78
        ? 'Add the missing cards, or use `structure.type: freeform` for a partial deck.'
        : 'List additional cards in `structure.extras`.',
    );
    return;
  }
  const expected =
    structure.type === 'suits-ranks' && structure.suits && structure.ranks
      ? structure.suits.length * structure.ranks.length
      : structure.type === 'numbered' || structure.type === 'freeform'
        ? structure.count
        : undefined;
  if (expected !== undefined && standard !== expected) {
    reportAt(
      run,
      doc,
      '/structure',
      'STRUCTURE_COUNT_MISMATCH',
      `The structure describes ${plural(expected, 'card')} but the deck lists ${standard} (not counting \`extras\`).`,
    );
  }
}

function loadMeanings(run: Run, deckDoc: Doc<DeckManifest>, base: string): MeaningsFile[] {
  const deck = deckDoc.value;
  const dir = resolveRef(base, 'meanings');
  const found = new Map<string, string>(); // locale -> path
  for (const path of run.files.keys()) {
    if (dir === undefined || !path.startsWith(`${dir}/`)) continue;
    const name = path.slice(dir.length + 1);
    if (!name.includes('/') && name.endsWith('.yaml'))
      found.set(name.slice(0, -'.yaml'.length), path);
  }
  for (const locale of deck.locales) {
    if (!found.has(locale)) {
      reportAt(
        run,
        deckDoc,
        '/locales',
        'MEANINGS_FILE_MISSING',
        `Locale \`${locale}\` is listed but \`meanings/${locale}.yaml\` does not exist.`,
        missingHint(run, `${dir}/${locale}.yaml`) ??
          'Cards show no meaning text in this locale until the file exists.',
      );
    }
  }
  const ordered = [...found].sort(([a], [b]) => rank(deck.locales, a) - rank(deck.locales, b));
  const out: MeaningsFile[] = [];
  for (const [locale, path] of ordered) {
    const doc = readYaml(run, path);
    if (!doc || !checkSchema<MeaningsFile>(run, 'meanings', doc)) continue;
    checkMeanings(run, doc, deck, locale);
    out.push(doc.value);
  }
  return out;
}

function rank(locales: readonly string[], locale: string): number {
  const i = locales.indexOf(locale);
  return i < 0 ? locales.length : i;
}

function checkMeanings(run: Run, doc: Doc<MeaningsFile>, deck: DeckManifest, fileLocale: string) {
  const m = doc.value;
  if (m.deck !== deck.id)
    reportAt(
      run,
      doc,
      '/deck',
      'MEANINGS_MISMATCH',
      `This file is for deck \`${m.deck}\` but sits in deck \`${deck.id}\`.`,
      `Set \`deck: ${deck.id}\`.`,
    );
  if (m.locale !== fileLocale)
    reportAt(
      run,
      doc,
      '/locale',
      'MEANINGS_MISMATCH',
      `\`locale: ${m.locale}\` does not match the file name \`${fileLocale}.yaml\`.`,
      'Rename the file or fix `locale`.',
    );
  if (!deck.locales.includes(fileLocale))
    reportAt(
      run,
      doc,
      '',
      'MEANINGS_LOCALE_UNLISTED',
      `\`${fileLocale}\` is not in the deck's \`locales\`.`,
      'Add it to `locales` in deck.yaml.',
    );
  const cards = new Map(deck.cards.map((c) => [c.key, c]));
  for (const [key, meaning] of Object.entries(m.cards)) {
    const card = cards.get(key);
    if (!card) {
      const hint = /^\d+$/.test(key)
        ? 'YAML reads unquoted digits as a number: quote the key, e.g. `"01":`.'
        : unknownKeyHint(key, cards);
      reportAt(
        run,
        doc,
        `/cards/${esc(key)}`,
        'MEANINGS_UNKNOWN_CARD',
        `Deck \`${deck.id}\` has no card \`${key}\`.`,
        hint,
      );
      continue;
    }
    orientationKeyIssues(run, doc, `/cards/${esc(key)}`, deck, card, meaning);
  }
}

export function orientationKeyIssues(
  run: Run,
  doc: Doc,
  pointer: string,
  deck: DeckManifest,
  card: DeckCard,
  meaning: Pick<CardMeaning, 'by_orientation'>,
) {
  const model = orientationModelFor(deck, card);
  // Continuous keys (`deg:n`) never match a text key; resolution falls back to `upright`.
  const allowed = model.type === 'continuous' ? ['upright'] : orientationKeys(model);
  for (const k of Object.keys(meaning.by_orientation ?? {})) {
    if (!allowed.includes(k)) {
      reportAt(
        run,
        doc,
        `${pointer}/by_orientation/${esc(k)}`,
        'ORIENTATION_KEY_UNKNOWN',
        `Card \`${card.key}\` (orientation \`${model.type}\`) never has orientation \`${k}\`, so this text is never shown.`,
        `Keys for this card: ${allowed.map((a) => `\`${a}\``).join(', ')}.`,
      );
    }
  }
}

export function unknownKeyHint(
  key: string,
  cards: ReadonlyMap<string, unknown>,
): string | undefined {
  const near = [...cards.keys()].find(
    (k) => k.replace(/-/g, '') === key.replace(/[-_ ]/g, '').toLowerCase(),
  );
  return near ? `Did you mean \`${near}\`?` : undefined;
}

function checkImages(run: Run, doc: Doc<DeckManifest>, base: string, loaded: LoadedDeck) {
  const images = doc.value.images;
  if (!images) return;
  const requireImage = (
    path: string | undefined,
    pointer: string,
    what: string,
  ): path is string => {
    if (has(run, path) && packFileKind(path) === 'image') {
      run.used.add(path);
      return true;
    }
    reportAt(
      run,
      doc,
      pointer,
      'IMAGE_MISSING',
      `${what} \`${path ?? '(none)'}\` does not exist.`,
      missingHint(run, path),
    );
    return false;
  };
  if (images.back !== undefined) {
    const back = resolveRef(base, images.back);
    if (requireImage(back, '/images/back', 'Card back')) loaded.back = back;
  }
  if (images.type === 'files') {
    doc.value.cards.forEach((c, i) => {
      const name = c.image ?? images.pattern?.replaceAll('{key}', c.key);
      if (name === undefined) {
        reportAt(
          run,
          doc,
          `/cards/${i}`,
          'IMAGE_MISSING',
          `Card \`${c.key}\` has no \`image\` and the deck has no \`images.pattern\`.`,
          'Add `pattern: "{key}.webp"` under `images`, or an `image` on the card.',
        );
        return;
      }
      const path = resolveRef(base, images.path ?? '', name);
      if (
        requireImage(
          path,
          c.image ? `/cards/${i}/image` : '/images/pattern',
          `Image for card \`${c.key}\``,
        )
      )
        loaded.images[c.key] = path;
    });
    return;
  }
  // atlas
  const image = images.image === undefined ? undefined : resolveRef(base, images.image);
  const mapPath = images.map === undefined ? undefined : resolveRef(base, images.map);
  if (images.image === undefined || images.map === undefined) {
    reportAt(
      run,
      doc,
      '/images',
      'ATLAS_INVALID',
      '`images.type: atlas` needs both `image` and `map`.',
    );
    return;
  }
  const imageOk = requireImage(image, '/images/image', 'Atlas image');
  if (!has(run, mapPath)) {
    reportAt(
      run,
      doc,
      '/images/map',
      'IMAGE_MISSING',
      `Atlas map \`${mapPath ?? images.map}\` does not exist.`,
      missingHint(run, mapPath),
    );
    return;
  }
  const map = readJson(run, mapPath);
  if (map === undefined) return;
  const rects = atlasRects(map);
  if (!rects) {
    report(
      run,
      'ATLAS_INVALID',
      'The atlas map must be a JSON object `{ "<card key>": { "x": 0, "y": 0, "w": 600, "h": 600 } }` with non-negative numbers.',
      { file: mapPath },
    );
    return;
  }
  doc.value.cards.forEach((c, i) => {
    if (!Object.hasOwn(rects, c.key))
      reportAt(
        run,
        doc,
        `/cards/${i}`,
        'IMAGE_MISSING',
        `The atlas map has no entry for card \`${c.key}\`.`,
        `Add "${c.key}": { "x": ..., "y": ..., "w": ..., "h": ... } to ${mapPath}.`,
      );
  });
  if (imageOk) loaded.atlas = { image, map: rects };
}

function atlasRects(value: unknown): Record<string, AtlasRect> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const entries: [string, AtlasRect][] = [];
  for (const [key, r] of Object.entries(value)) {
    if (!r || typeof r !== 'object') return undefined;
    const { x, y, w, h } = r as Record<string, unknown>;
    const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
    if (!ok(x) || !ok(y) || !ok(w) || !ok(h)) return undefined;
    entries.push([key, { x, y, w, h }]);
  }
  // fromEntries defines own properties, so a `__proto__` key cannot reach the prototype.
  return Object.fromEntries(entries);
}
