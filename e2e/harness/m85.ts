// M8.5 helpers: four FIXTURE guides that carry background entries (not real content), imported through the real import route. Each is the
// active guide of its scope, so a built-in guide that arrives later for the same scope cannot change what the tests read. Written in this
// file, not read from fixtures/packs, because the targets must be packs the server really has (the RWS deck, the horseshoe spread, the
// I Ching and 紫微 method packs) and the entries must exercise every field the Background shows.
import { strToU8, zipSync } from 'fflate';
import { type Diary, expect } from '../fixtures.js';

const zip = (files: Record<string, string>) =>
  Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));

const manifest = (
  id: string,
  scope: string,
  name: string,
  locales: string[],
  target: string,
) => `schema: seshatlas/guide/v1
id: ${id}
version: 1.0.0
name: { en: "${name}", zh-CN: "${name}（中文）" }
license: { spdx: "CC0-1.0" }
scope: ${scope}
locales: [${locales.join(', ')}]
targets:
  - ${target}
`;
const head = (guide: string, locale: string) => `schema: seshatlas/guide-background/v1
guide: ${guide}
locale: ${locale}
entries:
`;
const draft = `review: { status: draft, drafted_by: agent, date: "2026-11-06" }`;
const reviewed = `review: { status: reviewed, drafted_by: human, checked_by: "Fixture owner", date: "2026-11-08" }`;

/** The words every fixture entry is checked by, in the three interface languages. */
export const TEXT = {
  deckTitle: 'Where the fixture deck comes from',
  cardTitle: 'The fixture card’s picture',
  suitTitle: 'The word suit',
  spreadTitle: 'The fixture spread’s layout',
  positionTitle: 'The fixture position',
  methodTitle: 'The fixture method’s texts',
  chartTitle: 'The fixture chart method’s school',
  zhDeckTitle: '夹具牌组的来历',
  zhMethodTitle: '夹具方法的文本',
} as const;

const tarotEn = `${head('bg-tarot', 'en')}  - id: deck-origin
    target: { kind: deck, id: rws-1909 }
    title: "${TEXT.deckTitle}"
    kind: provenance
    certainty: disputed
    body: |
      The fixture deck was *printed* in 1909. Two accounts of its first edition are given here.

      - one account
      - another account
    sources:
      - { cite: "Fixture book, p. 5" }
      - { cite: "A fixture web page", url: "https://example.org/fixture-page", accessed: "2026-11-05", reports_dispute: true }
      - { cite: "A short quotation", quote: "a short fixture quotation", quote_license: "public-domain" }
    ${draft}
  - id: card-picture
    target: { kind: card, deck: rws-1909, key: major-18 }
    title: "${TEXT.cardTitle}"
    kind: iconography
    certainty: traditional
    body: "The fixture card is drawn with two towers and a pool, as the fixture book describes it."
    sources:
      - { cite: "Fixture book, plate 18" }
    ${reviewed}
  - id: suit-word
    target: { kind: term, id: "tarot:suit" }
    title: "${TEXT.suitTitle}"
    kind: etymology
    certainty: documented
    body: "The word comes from the fixture dictionary."
    sources:
      - { cite: "Fixture dictionary, s.v. suit" }
    ${draft}
`;
const tarotZh = `${head('bg-tarot', 'zh-CN')}  - id: deck-origin
    target: { kind: deck, id: rws-1909 }
    title: "${TEXT.zhDeckTitle}"
    kind: provenance
    certainty: disputed
    body: "夹具牌组印于一九〇九年，此处列出对首版的两种说法。"
    sources:
      - { cite: "夹具书，第5页" }
      - { cite: "夹具网页", url: "https://example.org/fixture-page", accessed: "2026-11-05", reports_dispute: true }
    ${draft}
`;
const termsFile = (locale: string, short: string) => `schema: seshatlas/guide-terms/v1
guide: bg-tarot
locale: ${locale}
terms:
  "tarot:suit":
    term: "${locale === 'en' ? 'Suit' : '花色'}"
    short: "${short}"
`;

const spreadsEn = `${head('bg-spreads', 'en')}  - id: layout
    target: { kind: spread, id: horseshoe-7 }
    title: "${TEXT.spreadTitle}"
    kind: method
    certainty: documented
    body: "The fixture spread is laid in an arc, as the fixture book shows."
    sources:
      - { cite: "Fixture book, p. 90", url: "https://example.org/spread", accessed: "2026-11-05" }
    ${draft}
  - id: present
    target: { kind: position, spread: horseshoe-7, key: present }
    title: "${TEXT.positionTitle}"
    kind: history
    certainty: unknown
    body: "No origin is known for this position, and the fixture book says so."
    sources:
      - { cite: "Fixture book, p. 91" }
    ${reviewed}
`;

// An I Ching guide with a Chinese file only: in an English interface its text is marked as Chinese (WCAG 3.1.2).
const ichingZh = `${head('bg-iching', 'zh-CN')}  - id: texts
    target: { kind: method, id: iching }
    title: "${TEXT.zhMethodTitle}"
    kind: history
    certainty: documented
    body: "夹具方法的文本见夹具书。"
    sources:
      - { cite: "夹具书，第9页", url: "https://example.org/yi", accessed: "2026-11-05" }
    ${draft}
`;

const ziweiEn = `${head('bg-ziwei', 'en')}  - id: school
    target: { kind: method, id: ziwei-default }
    title: "${TEXT.chartTitle}"
    kind: history
    certainty: traditional
    body: "The fixture school is told of in the fixture book."
    sources:
      - { cite: "Fixture book, p. 12" }
    ${draft}
`;

/** guide id, scope, files */
const GUIDES: [string, string, Record<string, string>][] = [
  [
    'bg-tarot',
    'tarot',
    {
      'guide.yaml': manifest(
        'bg-tarot',
        'tarot',
        'Tarot history',
        ['en', 'zh-CN'],
        '{ kind: deck, id: rws-1909 }',
      ),
      'background/en.yaml': tarotEn,
      'background/zh-CN.yaml': tarotZh,
      'terms/en.yaml': termsFile('en', 'One of the four groups of numbered cards.'),
      'terms/zh-CN.yaml': termsFile('zh-CN', '四个编号牌组之一。'),
    },
  ],
  [
    'bg-spreads',
    'spreads',
    {
      'guide.yaml': manifest(
        'bg-spreads',
        'spreads',
        'Spread history',
        ['en'],
        '{ kind: spread, id: horseshoe-7 }',
      ),
      'background/en.yaml': spreadsEn,
    },
  ],
  [
    'bg-iching',
    'iching',
    {
      'guide.yaml': manifest(
        'bg-iching',
        'iching',
        'I Ching history',
        ['zh-CN'],
        '{ kind: method, id: iching }',
      ),
      'background/zh-CN.yaml': ichingZh,
    },
  ],
  [
    'bg-ziwei',
    'ziwei',
    {
      'guide.yaml': manifest(
        'bg-ziwei',
        'ziwei',
        'Ziwei history',
        ['en'],
        '{ kind: method, id: ziwei-default }',
      ),
      'background/en.yaml': ziweiEn,
    },
  ],
];

/** Imports the fixture guides, chooses them for their scopes and sets the mode. */
export async function installBackgroundGuides(diary: Diary, beginner = true) {
  for (const [id, , files] of GUIDES) {
    const response = await diary.importPack(zip(files));
    expect(response.ok(), `${id}: ${await response.text()}`).toBe(true);
  }
  await diary.updateSettings({
    beginner_mode: beginner,
    guide_packs: { active: Object.fromEntries(GUIDES.map(([id, scope]) => [scope, id])) },
  });
}

/** The routes with a Background and the title of the entry each one shows. */
export const RWS = encodeURIComponent('rws-1909@1.0.0');
export const ROUTES = {
  deck: [`/library/decks/${RWS}`, TEXT.deckTitle],
  card: [`/cards/${encodeURIComponent('tarot:major:18')}?deck=${RWS}`, TEXT.cardTitle],
  spread: [`/library/spreads/${encodeURIComponent('horseshoe-7@1.0.0')}`, TEXT.spreadTitle],
  method: ['/library/methods/iching', TEXT.zhMethodTitle],
} as const;
