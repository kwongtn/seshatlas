// Interpretation language (SPEC §5.10, §8.6): a cheap script and stop-word heuristic, not a model.
// Returns a BCP 47 tag from the app's locale set, or `und` when the evidence is thin.
import { findFences } from './scan.js';

const HAN = /\p{Script=Han}/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HANGUL = /\p{Script=Hangul}/u;
const LATIN = /\p{Script=Latin}/u;
// Frequent characters whose simplified and traditional forms differ.
const SIMPLIFIED = new Set(
  '这们说时会来为过还对发经现关应进实开问题与后动么个样学点书长门东车马见风飞爱读让钱觉气场边头员话认请转变运阵剑币圣权节恋义' +
    '隐响该识业观导际难欢选择结级处务给没视决获办',
);
const TRADITIONAL = new Set(
  '這們說時會來為過還對發經現關應進實開問題與後動麼個樣學點書長門東車馬見風飛愛讀讓錢覺氣場邊頭員話認請轉變運陣劍幣聖權節戀義' +
    '隱響該識業觀導際難歡選擇結級處務給沒視決獲辦',
);
const STOP_WORDS: Readonly<Record<string, ReadonlySet<string>>> = {
  en: new Set(
    'the and of to a in is you that it for this with your be are as on not or can may will what'.split(
      ' ',
    ),
  ),
  ms: new Set(
    'yang dan di ini itu untuk dengan tidak akan ada anda kepada dalam boleh juga'.split(' '),
  ),
};
const MIN_EVIDENCE = 6;

/** Text without fenced code and URLs, which say nothing about the language of the prose. */
function prose(text: string): string {
  let out = '';
  let at = 0;
  for (const f of findFences(text)) {
    out += `${text.slice(at, f.start)} `;
    at = f.end;
  }
  return `${out}${text.slice(at)}`.replace(/https?:\/\/\S+/g, ' ');
}

/**
 * `zh-CN` / `zh-TW` / `zh` for Han-dominant text (by simplified vs traditional character counts),
 * `ja` with kana, `ko` with Hangul, `en` / `ms` by stop words for Latin text, else `und`.
 */
export function detectLanguage(text: string): string {
  let han = 0;
  let kana = 0;
  let hangul = 0;
  let simplified = 0;
  let traditional = 0;
  const sample = prose(text.slice(0, 50_000));
  for (const ch of sample) {
    if (KANA.test(ch)) kana++;
    else if (HANGUL.test(ch)) hangul++;
    else if (HAN.test(ch)) {
      han++;
      if (SIMPLIFIED.has(ch)) simplified++;
      else if (TRADITIONAL.has(ch)) traditional++;
    }
  }
  const words = sample
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w && LATIN.test(w));
  // A CJK character carries about as much as a Latin word.
  const cjk = han + kana + hangul;
  if (cjk >= MIN_EVIDENCE / 2 && cjk >= words.length) {
    if (kana * 10 >= cjk) return 'ja';
    if (hangul * 2 >= cjk) return 'ko';
    if (simplified > traditional) return 'zh-CN';
    if (traditional > simplified) return 'zh-TW';
    return 'zh';
  }
  if (words.length < MIN_EVIDENCE) return 'und';
  let best = 'und';
  let bestHits = 0;
  for (const [lang, stops] of Object.entries(STOP_WORDS)) {
    const hits = words.filter((w) => stops.has(w)).length;
    if (hits > bestHits) [best, bestHits] = [lang, hits];
  }
  return bestHits * 20 >= words.length ? best : 'und';
}
