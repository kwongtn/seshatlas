#!/usr/bin/env node
// Citation check for the built-in guide packs (docs/ideas/m8-beginner-mode.md section 5.2, rule 6; docs/GUIDE-PACKS.md).
// The mechanical half of the independent second pass: does each cited URL answer, does a `quote` occur on its page,
// does every URL have `accessed` and use https, how many sources has each term. It judges nothing: "the page exists" is not
// "the page supports the sentence". It needs the network, so it is NOT part of `corepack pnpm check`. A report tool: exit 0
// unless the command line is wrong (2).
//
//   node scripts/check-guide-citations.mjs [--guide <id>] [--cache <dir>] [--out <report.md>] [--json <file>]
//                                          [--concurrency 1..4] [--retry-unverified]
//
// Politeness: User-Agent Mozilla/5.0, 20 s timeout, at most 4 requests in flight, at most one request start per second per host,
// each distinct URL fetched once and cached (default cache: os.tmpdir(), never the repository).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parse as parseYaml } from 'yaml';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GUIDES_DIR = join(ROOT, 'packages/packs/guides');
const HANDOFFS_DIR = join(ROOT, 'docs/handoffs');
const TIMEOUT_MS = 20_000;
const PER_HOST_MS = 1000;
const MAX_TEXT = 12_000_000;
// Chinese is denser: four characters are a quotation, four Latin letters are not.
const isShortQuote = (q) => [...q].length < (/[\u3400-\u9fff]/.test(q) ? 4 : 8);

// ---------------------------------------------------------------------------------------------------------------------
// Reading the guides

/** Every source of one terms/*.yaml or background/*.yaml file, flat, with where it came from. */
export function parseGuideFile(text, file) {
  const doc = parseYaml(text);
  if (!doc || typeof doc !== 'object') return [];
  const items = doc.terms
    ? Object.entries(doc.terms).map(([id, v]) => [id, 'term', v])
    : (doc.entries ?? []).map((v) => [v.id, 'entry', v]);
  const out = [];
  for (const [termId, kind, item] of items) {
    (item?.sources ?? []).forEach((s, i) => {
      out.push({
        guide: doc.guide,
        file,
        locale: doc.locale,
        kind,
        termId: String(termId),
        n: i + 1,
        cite: s.cite ?? '',
        url: s.url ? String(s.url).trim() : undefined,
        accessed: s.accessed ? String(s.accessed) : undefined,
        quote: s.quote ? String(s.quote) : undefined,
        reportsDispute: s.reports_dispute === true,
      });
    });
    if (!(item?.sources ?? []).length)
      out.push({ guide: doc.guide, file, locale: doc.locale, kind, termId: String(termId), n: 0 });
  }
  return out;
}

/** Reads every guide folder under `dir` (or only `only`). Returns the guide ids and a flat list of sources. */
export function collectSources(dir, only) {
  const guides = readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && (!only || d.name === only))
    .map((d) => d.name)
    .sort();
  const sources = [];
  for (const g of guides) {
    for (const sub of ['terms', 'background']) {
      const sd = join(dir, g, sub);
      if (!existsSync(sd)) continue;
      for (const f of readdirSync(sd)
        .filter((n) => n.endsWith('.yaml'))
        .sort()) {
        const rel = `${g}/${sub}/${f}`;
        for (const s of parseGuideFile(readFileSync(join(sd, f), 'utf8'), rel)) {
          if (s.n === 0) continue; // an item with no source at all is the gate's business (guides.test.ts)
          sources.push({ ...s, guide: g });
        }
      }
    }
  }
  return { guides, sources };
}

/** An archive.org item page holds metadata only; the book's text is the _djvu.txt file of the item. */
export function textUrlFor(url) {
  const m = /^https:\/\/archive\.org\/details\/([^/?#]+)/i.exec(url);
  return m ? `https://archive.org/download/${m[1]}/${m[1]}_djvu.txt` : null;
}

/** One fetch per page: a URL without its #fragment, which no server sees. */
export const fetchKey = (url) => url.trim().split('#')[0];

/** Distinct fetch keys, in first-seen order, each with the number of sources that cite it. */
export function distinctUrls(sources) {
  const m = new Map();
  for (const s of sources) if (s.url) m.set(fetchKey(s.url), (m.get(fetchKey(s.url)) ?? 0) + 1);
  return m;
}

const hostOf = (url) => {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return '';
  }
};

// Sources that are a pointer to others (encyclopaedias, dictionaries). A term resting only on these is flagged.
const REFERENCE_HOSTS =
  /(^|\.)(wikipedia\.org|wiktionary\.org|dictionary\.com|merriam-webster\.com|collinsdictionary\.com|oed\.com|oxfordlearnersdictionaries\.com|oxforddictionaries\.com|dictionary\.cambridge\.org|thefreedictionary\.com|vocabulary\.com|britannica\.com|zdic\.net|moedict\.tw|baike\.baidu\.com|baike\.com)$/i;
export function isReferenceSource(s) {
  return s.url
    ? REFERENCE_HOSTS.test(hostOf(s.url))
    : /wikipedia|wiktionary|dictionary|词典|辞典|百科/i.test(s.cite ?? '');
}

// ---------------------------------------------------------------------------------------------------------------------
// Text: HTML to plain text, and the quote comparison

const NAMED = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  copy: '©',
  shy: '',
  middot: '·',
  times: '×',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  uuml: 'ü',
  ouml: 'ö',
  auml: 'ä',
  ccedil: 'ç',
  oacute: 'ó',
  aacute: 'á',
  iacute: 'í',
  thinsp: ' ',
};
export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const cp =
        e[1].toLowerCase() === 'x'
          ? Number.parseInt(e.slice(2), 16)
          : Number.parseInt(e.slice(1), 10);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

const BLOCK_TAG =
  /<\/?(?:p|div|br|li|ul|ol|dl|dt|dd|tr|td|th|table|thead|tbody|h[1-6]|section|article|aside|header|footer|nav|blockquote|pre|hr|figure|figcaption|caption|main|form)\b[^>]*>/gi;

export function htmlTitle(html) {
  const m = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? decodeEntities(m[1]).replace(/\s+/g, ' ').trim() : '';
}

/** Tags out, block tags become a space (words stay apart), inline tags vanish (a CJK sentence stays whole), entities decoded. */
export function htmlToText(html) {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<sup\b[^>]*class="[^"]*\breference\b[^"]*"[^>]*>[\s\S]*?<\/sup>/gi, '')
      .replace(BLOCK_TAG, ' ')
      .replace(/<\/?[a-z][^>]*>/gi, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Width, quotes, dashes, ellipsis, whitespace and case are normalised on both sides. Simplified and Traditional are NOT
 * converted: a Traditional quote against a Simplified page is a mismatch and is reported as one.
 */
export function normalise(s) {
  return s
    .normalize('NFKC')
    .replace(/[­​-‏‪-‮⁠﻿]/g, '')
    .replace(/[‘’‚‛′`´]/g, "'")
    .replace(/[“”„‟″«»「」『』]/g, '"')
    .replace(/[‐‑‒–—―−﹣]/g, '-')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** The second tier: no whitespace and no punctuation at all (an inline tag or a footnote mark cannot break the match). */
export const loose = (s) => normalise(s).replace(/[\p{P}\p{S}\s]+/gu, '');

/** A quote may join passages with "..." or "[...]": each part must occur, in order. */
export const splitEllipsis = (q) =>
  q
    .split(/\s*(?:\[\s*\.{3}\s*\]|\.{3})\s*/)
    .map((x) => x.trim())
    .filter(Boolean);

/** Index of the first fragment that does not occur after the previous one, or -1 when all do. */
function firstMissing(hay, fragments) {
  let from = 0;
  for (let i = 0; i < fragments.length; i++) {
    const at = hay.indexOf(fragments[i], from);
    if (at < 0) return i;
    from = at + fragments[i].length;
  }
  return -1;
}

/** The text of `hay` around the longest prefix or suffix of `frag` that does occur (binary search: if k chars match, k-1 do). */
export function nearestWindow(hay, frag, pad = 60, min = 6) {
  const longest = (get) => {
    let lo = 0;
    let hi = frag.length - 1;
    let best = null;
    while (lo <= hi) {
      const k = (lo + hi) >> 1;
      const at = hay.indexOf(get(k), 0);
      if (at >= 0) {
        best = { len: k, at };
        lo = k + 1;
      } else hi = k - 1;
    }
    return best;
  };
  const pre = longest((k) => frag.slice(0, k));
  const suf = longest((k) => frag.slice(frag.length - k));
  const preHit = pre && pre.len >= min ? { len: pre.len, start: pre.at } : null;
  const sufHit =
    suf && suf.len >= min
      ? { len: suf.len, start: Math.max(0, suf.at - (frag.length - suf.len)) }
      : null;
  const hit = [preHit, sufHit].filter(Boolean).sort((a, b) => b.len - a.len)[0];
  if (!hit) return null;
  return {
    matched: Math.min(hit.len, frag.length),
    text: hay.slice(Math.max(0, hit.start - pad), hit.start + frag.length + pad),
  };
}

/** found (exact after normalising, or loose = also ignoring punctuation) or not-found with the nearest window of the page. */
export function findQuote(pageText, quote) {
  const frags = splitEllipsis(normalise(quote));
  if (!frags.length) return { verdict: 'unverifiable', reason: 'empty quote' };
  const hay = normalise(pageText);
  const miss = firstMissing(hay, frags);
  if (miss < 0) return { verdict: 'found', match: 'exact' };
  const looseFrags = frags.map(loose).filter(Boolean);
  if (looseFrags.length && firstMissing(loose(pageText), looseFrags) < 0)
    return { verdict: 'found', match: 'loose' };
  return { verdict: 'not-found', fragment: frags[miss], window: nearestWindow(hay, frags[miss]) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Classifying a fetch

const BOT_PHRASES =
  /just a moment|attention required|checking your browser|verify you are (?:a )?human|are you a robot|access denied|enable javascript and cookies|captcha|unusual traffic|request blocked|pardon our interruption/i;
const SOFT_404 = /\b(?:404|page not found|not found|no longer available)\b/i;

export function looksLikeBotCheck(title, text) {
  return BOT_PHRASES.test(title) || (text.length < 20_000 && BOT_PHRASES.test(text.slice(0, 3000)));
}

/** The final address is a different place, not a trailing slash, a case, http to https, or `www.`. */
export function isMaterialRedirect(orig, final) {
  try {
    const a = new URL(orig);
    const b = new URL(final);
    const host = (u) => u.host.toLowerCase().replace(/^www\./, '');
    const path = (u) => {
      let p = u.pathname;
      try {
        p = decodeURIComponent(p);
      } catch {}
      return p.toLowerCase().replace(/(?:\/index)?\.(?:html?|php)$|\/$/, '');
    };
    return host(a) !== host(b) || path(a) !== path(b);
  } catch {
    return false;
  }
}

/** A thrown fetch error: timeout, or broken (DNS, TLS, connection). `err` is {name, code, message}. */
export function classifyError(err) {
  const code = err?.code ?? '';
  const name = err?.name ?? '';
  if (name === 'TimeoutError' || name === 'AbortError' || /TIMEOUT|ETIMEDOUT/.test(code)) {
    return { verdict: 'timeout', detail: `no answer in ${TIMEOUT_MS / 1000} s` };
  }
  if (/^(ENOTFOUND|EAI_AGAIN|ENODATA)$/.test(code))
    return { verdict: 'broken', detail: `DNS failure (${code})` };
  if (/CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(code))
    return { verdict: 'broken', detail: `TLS error (${code})` };
  return {
    verdict: 'broken',
    detail: `connection error (${code || name || err?.message || 'unknown'})`,
  };
}

/**
 * One cache entry ({url, status, finalUrl, contentType, title, text, error}) to a verdict.
 * ok | broken (404, 410, DNS, TLS, connection, soft 404) | blocked (401, 403, 429, other 4xx, 5xx, bot-check page: unverifiable,
 * not a failure) | timeout | redirected (2xx, but the final address is a different page).
 * `textOk` says whether there is page text to search for a quote.
 */
export function classifyFetch(e) {
  if (e.error) return { ...classifyError(e.error), textOk: false };
  const s = e.status;
  if (s >= 200 && s < 300) {
    if (e.text === undefined)
      return {
        verdict: 'ok',
        detail: `HTTP ${s}, not text (${e.contentType || 'no type'})`,
        textOk: false,
      };
    if (looksLikeBotCheck(e.title ?? '', e.text))
      return { verdict: 'blocked', detail: 'bot-check page', textOk: false };
    if (e.title && SOFT_404.test(e.title) && e.text.length < 5000) {
      return {
        verdict: 'broken',
        detail: `soft 404 (title "${e.title.slice(0, 60)}")`,
        textOk: false,
      };
    }
    if (e.text.length < 200) {
      return {
        verdict: 'blocked',
        detail: `HTTP ${s}, almost no text (script-rendered or an interstitial)`,
        textOk: false,
      };
    }
    if (e.finalUrl && isMaterialRedirect(e.url, e.finalUrl)) {
      return { verdict: 'redirected', detail: `HTTP ${s} after redirect`, textOk: true };
    }
    return { verdict: 'ok', detail: `HTTP ${s}`, textOk: true };
  }
  if (s === 404 || s === 410) return { verdict: 'broken', detail: `HTTP ${s}`, textOk: false };
  if (s === 401 || s === 403 || s === 429)
    return { verdict: 'blocked', detail: `HTTP ${s}`, textOk: false };
  if (s >= 500)
    return { verdict: 'blocked', detail: `HTTP ${s} server error (unverifiable)`, textOk: false };
  if (s >= 400) return { verdict: 'blocked', detail: `HTTP ${s} (unverifiable)`, textOk: false };
  return { verdict: 'broken', detail: `HTTP ${s} with no target`, textOk: false };
}

// ---------------------------------------------------------------------------------------------------------------------
// Fetching: one request per URL, cached, polite

const TEXT_TYPE = /html|xml|json|text\/|markdown/i;

function decodeBody(buf, contentType) {
  const head = new TextDecoder('latin1').decode(buf.subarray(0, 2048));
  const cs =
    /charset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1] ??
    /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1] ??
    'utf-8';
  try {
    return new TextDecoder(cs).decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}

export async function fetchPage(url) {
  const e = { url, fetchedAt: new Date().toISOString() };
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        'User-Agent': 'Mozilla/5.0',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
        'Accept-Language': 'en,zh-CN;q=0.8,zh;q=0.6',
      },
    });
    e.status = res.status;
    e.finalUrl = res.url;
    e.contentType = res.headers.get('content-type') ?? '';
    if (res.status >= 200 && res.status < 300 && TEXT_TYPE.test(e.contentType)) {
      const raw = decodeBody(new Uint8Array(await res.arrayBuffer()), e.contentType);
      const isMarkup = /html|xml/i.test(e.contentType) || /^\s*<(?:!doctype|html)/i.test(raw);
      e.title = isMarkup ? htmlTitle(raw) : '';
      e.text = (isMarkup ? htmlToText(raw) : raw.replace(/\s+/g, ' ').trim()).slice(0, MAX_TEXT);
    } else await res.body?.cancel();
  } catch (err) {
    e.error = {
      name: err?.name,
      code: err?.cause?.code ?? err?.code,
      message: String(err?.message ?? err),
    };
  }
  return e;
}

const cacheFile = (dir, url) =>
  join(dir, `${createHash('sha1').update(url).digest('hex').slice(0, 20)}.json`);

function readCache(dir, url) {
  try {
    return JSON.parse(readFileSync(cacheFile(dir, url), 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Fetches every URL once (cache first), at most `concurrency` in flight and one request start per `perHostMs` per host.
 * `fetcher` is injectable for tests. Returns Map<url, entry>.
 */
export async function fetchAll(
  urls,
  {
    cacheDir,
    concurrency = 4,
    perHostMs = PER_HOST_MS,
    fetcher = fetchPage,
    retryUnverified = false,
    log = () => {},
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  } = {},
) {
  const out = new Map();
  const queue = [];
  for (const url of urls) {
    const cached = cacheDir ? readCache(cacheDir, url) : null;
    const v = cached ? classifyFetch(cached).verdict : null;
    if (cached && !(retryUnverified && (v === 'blocked' || v === 'timeout'))) out.set(url, cached);
    else queue.push(url);
  }
  const total = queue.length;
  log(`${urls.length} distinct URLs, ${urls.length - total} from the cache, ${total} to fetch`);
  const nextAt = new Map();
  let done = 0;
  async function worker() {
    while (queue.length) {
      const now = Date.now();
      const i = queue.findIndex((u) => (nextAt.get(hostOf(u)) ?? 0) <= now);
      if (i < 0) {
        await sleep(Math.max(10, Math.min(...queue.map((u) => nextAt.get(hostOf(u)))) - now));
        continue;
      }
      const [url] = queue.splice(i, 1);
      nextAt.set(hostOf(url), now + perHostMs);
      const entry = await fetcher(url);
      out.set(url, entry);
      if (cacheDir) writeFileSync(cacheFile(cacheDir, url), JSON.stringify(entry));
      const c = classifyFetch(entry);
      log(`[${++done}/${total}] ${c.verdict.padEnd(10)} ${c.detail} ${url}`);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Verdicts per source and per term

/** Adds urlVerdict, urlDetail, finalUrl and quoteVerdict to every source. `entries`: Map<fetchKey, cache entry>. */
export function judgeSources(sources, entries) {
  const verdicts = new Map();
  for (const [url, e] of entries) verdicts.set(url, classifyFetch(e));
  return sources.map((s) => {
    const r = { ...s, issues: [] };
    if (!s.url) {
      r.urlVerdict = 'none';
      r.quoteVerdict = s.quote ? 'unverifiable' : 'none';
      if (s.quote) r.quoteReason = 'no url';
      return r;
    }
    if (!/^https:\/\//i.test(s.url)) r.issues.push('not-https');
    if (!s.accessed) r.issues.push('no-accessed');
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(s.accessed)) r.issues.push('bad-accessed');
    const key = fetchKey(s.url);
    const e = entries.get(key);
    const c = verdicts.get(key) ?? { verdict: 'broken', detail: 'not fetched', textOk: false };
    r.urlVerdict = c.verdict;
    r.urlDetail = c.detail;
    if (e?.finalUrl && c.verdict === 'redirected') r.finalUrl = e.finalUrl;
    const alt = s.quote ? textUrlFor(key) : null;
    const altEntry = alt ? entries.get(alt) : null;
    const altOk = altEntry && verdicts.get(alt)?.textOk;
    if (!s.quote) {
      r.quoteVerdict = 'none';
    } else if (alt && !altOk) {
      r.quoteVerdict = 'unverifiable';
      r.quoteReason = 'archive.org item page has no text and its full text file could not be read';
    } else if (!alt && (!c.textOk || e?.text === undefined)) {
      r.quoteVerdict = 'unverifiable';
      r.quoteReason =
        c.verdict === 'ok' || c.verdict === 'redirected' ? c.detail : `url ${c.verdict}`;
    } else {
      const q = findQuote(altOk ? altEntry.text : e.text, s.quote);
      r.quoteVerdict = q.verdict;
      if (alt) r.quoteVia = alt;
      if (q.match) r.quoteMatch = q.match;
      if (q.verdict === 'not-found') r.window = q.window;
      if (q.reason) r.quoteReason = q.reason;
    }
    return r;
  });
}

/** Status-file lines that call a term thin, as {guide, termId, file, line, text}. */
const STATUS_GUIDES = {
  'm83-pilot': ['tarot-glossary'],
  'm83-lenormand-playing': ['lenormand-glossary', 'playing-cards-glossary'],
  'm83-runes-spreads': ['runes-glossary', 'spreads-glossary'],
  'm83-iching': ['iching-glossary'],
  'm84b-bazi': ['bazi-glossary'],
  'm84b-ziwei': ['ziwei-glossary'],
  'm84b-western': ['western-astrology-glossary'],
};
const THIN_RE = /thin(?:nest)?\b|look (?:first|at these first)/i;
// "one source" in a table row is a verdict on that row's term; in prose it is usually an account of a fix.
const ROW_THIN_RE = /^\|.*(?:one source|single source)/i;

export function thinFlags(files, termIds) {
  // files: [{name, text}]; termIds: Map<guide, Set<termId>>
  const flags = [];
  for (const f of files) {
    const key = Object.keys(STATUS_GUIDES).find((k) => f.name.startsWith(k));
    const guides = key ? STATUS_GUIDES[key] : [...termIds.keys()];
    let inThinSection = false;
    f.text.split('\n').forEach((line, i) => {
      if (/^#{1,6}\s/.test(line)) inThinSection = THIN_RE.test(line);
      if (!inThinSection && !THIN_RE.test(line) && !ROW_THIN_RE.test(line)) return;
      // backticked and bold words may hold several words; a table's first cell only lists ids (so "A date for the joker" is no id)
      const words = new Set();
      const addWords = (t, re) => {
        for (const w of t.split(re)) if (w) words.add(w.replace(/[:：]+$/, ''));
      };
      for (const m of line.matchAll(/`([^`]+)`|\*\*([^*]+)\*\*/g))
        addWords(m[1] ?? m[2], /[\s,、;/()]+/);
      const first = /^\|\s*([^|]+?)\s*\|/.exec(line);
      if (first) addWords(first[1], /\s*[,、;]\s*/);
      for (const g of guides) {
        for (const id of termIds.get(g) ?? []) {
          const bare = id.slice(id.indexOf(':') + 1);
          const inLine =
            id.includes(':') &&
            new RegExp(`(?<![\\w:-])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(
              line,
            );
          if (inLine || words.has(id) || words.has(bare)) {
            flags.push({
              guide: g,
              termId: id,
              file: f.name,
              line: i + 1,
              text: line.trim().slice(0, 160),
            });
          }
        }
      }
    });
  }
  return flags;
}

const WEIGHTS = {
  broken: 5,
  notFound: 6,
  unverifiedOnly: 4,
  single: 3,
  referenceOnly: 3,
  thin: 3,
  noQuote: 1,
  blocked: 1,
  timeout: 1,
  redirected: 1,
  hygiene: 1,
};

/** One record per (guide, term id) across locales: counts, flags, a score and its reasons. */
export function summariseTerms(judged, thin = []) {
  const byTerm = new Map();
  for (const s of judged) {
    const k = `${s.guide}\t${s.termId}`;
    if (!byTerm.has(k)) byTerm.set(k, { guide: s.guide, termId: s.termId, locales: new Map() });
    const t = byTerm.get(k);
    if (!t.locales.has(s.locale)) t.locales.set(s.locale, []);
    t.locales.get(s.locale).push(s);
  }
  const thinBy = new Map();
  for (const f of thin)
    thinBy.set(`${f.guide}\t${f.termId}`, [...(thinBy.get(`${f.guide}\t${f.termId}`) ?? []), f]);
  const terms = [];
  for (const [k, t] of byTerm) {
    const all = [...t.locales.values()].flat();
    const brokenUrls = new Set(
      all.filter((s) => s.urlVerdict === 'broken').map((s) => fetchKey(s.url)),
    );
    const timeouts = new Set(
      all.filter((s) => s.urlVerdict === 'timeout').map((s) => fetchKey(s.url)),
    );
    const blockedUrls = new Set(
      all.filter((s) => s.urlVerdict === 'blocked').map((s) => fetchKey(s.url)),
    );
    const redirected = new Set(
      all.filter((s) => s.urlVerdict === 'redirected').map((s) => fetchKey(s.url)),
    );
    const notFound = all.filter((s) => s.quoteVerdict === 'not-found');
    const hygiene = all.filter((s) => s.issues.length);
    const unverifiedLocales = [];
    const singleLocales = [];
    const referenceLocales = [];
    for (const [loc, ss] of t.locales) {
      const urlSources = ss.filter((s) => s.url);
      if (
        urlSources.length &&
        !urlSources.some((s) => s.urlVerdict === 'ok' || s.urlVerdict === 'redirected')
      )
        unverifiedLocales.push(loc);
      if (ss.length === 1) singleLocales.push(loc);
      if (ss.every(isReferenceSource)) referenceLocales.push(loc);
    }
    const thinHits = thinBy.get(k) ?? [];
    const reasons = [];
    let score = 0;
    const add = (n, why) => {
      score += n;
      reasons.push(why);
    };
    if (brokenUrls.size)
      add(
        Math.min(15, WEIGHTS.broken * brokenUrls.size),
        `${brokenUrls.size} broken URL${brokenUrls.size > 1 ? 's' : ''}`,
      );
    if (notFound.length)
      add(WEIGHTS.notFound * notFound.length, `${notFound.length} quote not found`);
    if (unverifiedLocales.length)
      add(WEIGHTS.unverifiedOnly, `no URL resolves (${unverifiedLocales.join(', ')})`);
    if (singleLocales.length) add(WEIGHTS.single, `a single source (${singleLocales.join(', ')})`);
    if (referenceLocales.length)
      add(
        WEIGHTS.referenceOnly,
        `only encyclopaedia or dictionary sources (${referenceLocales.join(', ')})`,
      );
    if (thinHits.length) {
      const lines = [
        ...new Set(thinHits.map((h) => `${h.file.replace(/-status\.md$/, '')}:${h.line}`)),
      ];
      // named again in a second place (a table row and the open questions) is a stronger call
      add(
        WEIGHTS.thin + Math.min(2, lines.length - 1),
        `flagged thin by its drafter (${lines.join(', ')})`,
      );
    }
    const resolving = Math.min(
      ...[...t.locales.values()].map(
        (ss) =>
          new Set(
            ss
              .filter((s) => s.urlVerdict === 'ok' || s.urlVerdict === 'redirected')
              .map((s) => fetchKey(s.url)),
          ).size,
      ),
    );
    if (!all.some((s) => s.quoteVerdict === 'found'))
      add(WEIGHTS.noQuote, 'no quotation on a page to check');
    if (blockedUrls.size)
      add(
        Math.min(3, WEIGHTS.blocked * blockedUrls.size),
        `${blockedUrls.size} unverifiable (blocked) URL${blockedUrls.size > 1 ? 's' : ''}`,
      );
    if (timeouts.size) add(WEIGHTS.timeout, `${timeouts.size} timeout`);
    if (redirected.size) add(WEIGHTS.redirected, `${redirected.size} redirected elsewhere`);
    if (hygiene.length) add(WEIGHTS.hygiene, 'accessed missing or URL not https');
    terms.push({
      guide: t.guide,
      termId: t.termId,
      locales: [...t.locales.keys()],
      sources: Object.fromEntries([...t.locales].map(([l, ss]) => [l, ss.length])),
      brokenUrls: [...brokenUrls],
      unverifiedLocales,
      singleLocales,
      referenceLocales,
      notFound: notFound.length,
      thin: thinHits.map((h) => `${h.file}:${h.line}`),
      score,
      resolving,
      reasons,
    });
  }
  return terms.sort(
    (a, b) =>
      b.score - a.score ||
      a.resolving - b.resolving ||
      a.guide.localeCompare(b.guide) ||
      a.termId.localeCompare(b.termId),
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The report

const cell = (s) =>
  String(s ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\s+/g, ' ');
const VERDICTS = ['ok', 'broken', 'blocked', 'timeout', 'redirected'];

/** `id` for terms found in en, `id [zh-CN]` otherwise: the ids that cite one URL. */
function citedBy(ss) {
  const m = new Map();
  for (const s of ss) m.set(s.termId, new Set([...(m.get(s.termId) ?? []), s.locale]));
  return [...m]
    .map(([id, l]) =>
      l.has('en') || l.size > 1 ? `\`${id}\`` : `\`${id}\` [${[...l].join(', ')}]`,
    )
    .join(', ');
}

export function renderReport({ judged, terms, guides, generated, options }) {
  const L = [];
  const by = (g) => judged.filter((s) => s.guide === g);
  const urlsOf = (ss, v) => {
    const m = new Map();
    for (const s of ss)
      if (s.url && (!v || s.urlVerdict === v))
        m.set(fetchKey(s.url), [...(m.get(fetchKey(s.url)) ?? []), s]);
    return m;
  };
  L.push('# Guide citation check (M8)', '');
  L.push(
    `Generated ${generated} by \`scripts/check-guide-citations.mjs\`${options.guide ? ` (guide ${options.guide} only)` : ''}. Plan: docs/ideas/m8-beginner-mode.md section 5.2, rule 6. Rerun: \`node scripts/check-guide-citations.mjs --out docs/handoffs/m8-citation-check.md --json <file> [--cache <dir>] [--retry-unverified]\` (needs the network; the cache keeps a rerun from refetching).`,
    'This is the mechanical half of the independent pass. It says whether a URL answers and whether a quotation occurs on its page. It does **not** say that a page supports the sentence that cites it: that is the judgement pass, started from the ranked list below.',
    '',
  );
  L.push('## Summary', '');
  L.push(
    '| guide | terms | sources | no URL | distinct URLs | ok | broken | blocked | timeout | redirected | quotes | found | not found | unverifiable |',
  );
  L.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  const totals = {
    terms: 0,
    sources: 0,
    none: 0,
    urls: new Set(),
    q: 0,
    f: 0,
    nf: 0,
    u: 0,
    v: Object.fromEntries(VERDICTS.map((v) => [v, 0])),
  };
  const rows = {};
  for (const g of guides) {
    const ss = by(g);
    const urls = urlsOf(ss);
    const v = Object.fromEntries(VERDICTS.map((x) => [x, 0]));
    for (const ss2 of urls.values()) v[ss2[0].urlVerdict]++;
    const q = ss.filter((s) => s.quote);
    const r = {
      terms: new Set(ss.map((s) => s.termId)).size,
      sources: ss.length,
      none: ss.filter((s) => !s.url).length,
      urls: urls.size,
      v,
      q: q.length,
      f: q.filter((s) => s.quoteVerdict === 'found').length,
      nf: q.filter((s) => s.quoteVerdict === 'not-found').length,
      u: q.filter((s) => s.quoteVerdict === 'unverifiable').length,
    };
    rows[g] = r;
    totals.terms += r.terms;
    totals.sources += r.sources;
    totals.none += r.none;
    for (const u of urls.keys()) totals.urls.add(u);
    totals.q += r.q;
    totals.f += r.f;
    totals.nf += r.nf;
    totals.u += r.u;
    L.push(
      `| ${g} | ${r.terms} | ${r.sources} | ${r.none} | ${r.urls} | ${v.ok} | ${v.broken} | ${v.blocked} | ${v.timeout} | ${v.redirected} | ${r.q} | ${r.f} | ${r.nf} | ${r.u} |`,
    );
  }
  for (const ss2 of urlsOf(judged).values()) totals.v[ss2[0].urlVerdict]++;
  L.push(
    `| **all** | ${totals.terms} | ${totals.sources} | ${totals.none} | ${totals.urls.size} (distinct overall) | ${totals.v.ok} | ${totals.v.broken} | ${totals.v.blocked} | ${totals.v.timeout} | ${totals.v.redirected} | ${totals.q} | ${totals.f} | ${totals.nf} | ${totals.u} |`,
  );
  L.push(
    '',
    `**Result.** ${totals.urls.size} distinct URLs: ${totals.v.ok} ok, ${totals.v.redirected} redirected, ${totals.v.broken} broken, ${totals.v.blocked} blocked, ${totals.v.timeout} timed out. ${totals.q} quotations: ${totals.f} found, ${totals.nf} not found, ${totals.u} unverifiable. ${totals.sources - totals.none} of ${totals.sources} sources have a URL; the other ${totals.none} are books or the app's own files.`,
    '',
    '"sources" counts every `sources` item in `terms/*.yaml` and `background/*.yaml` of the guide, both locales (the zh-CN file repeats most English URLs). "distinct URLs" is per guide; the "all" row counts each page once. "Terms" counts distinct term ids.',
    '"no URL" sources (a book, the pack\'s own files) cannot be checked here. Verdicts: **ok** 2xx with text; **broken** 404, 410, DNS, TLS, connection failure or a soft 404; **blocked** 401, 403, 429, other 4xx, 5xx or a bot-check page (unverifiable, not a failure); **timeout** 20 s; **redirected** 2xx but the final host or path is a different page.',
    '',
  );

  L.push('## Ranked: the 25 terms most in need of a human or judgement pass', '');
  L.push(
    `Score weights: broken URL ${WEIGHTS.broken} (each, max 15), quote not found ${WEIGHTS.notFound} (each), no URL resolves ${WEIGHTS.unverifiedOnly}, single source ${WEIGHTS.single}, only encyclopaedia or dictionary sources ${WEIGHTS.referenceOnly}, drafter's own thin flag ${WEIGHTS.thin} (+1 for each further place it is named, max +2), no quotation to check ${WEIGHTS.noQuote}, blocked URL ${WEIGHTS.blocked} (each, max 3), timeout, redirect, missing \`accessed\` or non-https ${WEIGHTS.hygiene}. Ties: fewer resolving URLs first, then guide and id. A heuristic to order the work, not a verdict.`,
    '',
    '| # | term | score | why |',
    '|---:|---|---:|---|',
  );
  for (const [i, t] of terms.slice(0, 25).entries()) {
    L.push(
      `| ${i + 1} | \`${t.guide.replace(/-glossary$/, '')}\` \`${t.termId}\` | ${t.score} | ${cell(t.reasons.join('; '))} |`,
    );
  }
  const rest = terms.slice(25).filter((t) => t.score >= 3);
  const low = terms.slice(25).filter((t) => t.score > 0 && t.score < 3).length;
  if (rest.length || low) {
    L.push('');
    L.push(
      `Next, with a score of 3 or more (${rest.length}): ${rest.map((t) => `\`${t.termId}\` (${t.score})`).join(', ')}.${low ? ` ${low} more terms score 1 or 2 (a redirect, or no quotation to check); the per-term scores are in the JSON.` : ''}`,
    );
  }
  L.push('');

  for (const g of guides) {
    const ss = by(g);
    const r = rows[g];
    const gt = terms.filter((t) => t.guide === g);
    L.push(`## ${g}`, '');
    L.push(
      `${r.terms} terms, ${r.sources} sources (${r.none} without a URL), ${r.urls} distinct URLs: ok ${r.v.ok}, broken ${r.v.broken}, blocked ${r.v.blocked}, timeout ${r.v.timeout}, redirected ${r.v.redirected}. Quotes: ${r.q}, found ${r.f}, not found ${r.nf}, unverifiable ${r.u}.`,
      '',
    );
    const section = (title, items, render) => {
      L.push(`### ${title}`, '');
      if (!items.length) L.push('None.');
      else for (const it of items) L.push(render(it));
      L.push('');
    };
    section(
      'Broken URLs',
      [...urlsOf(ss, 'broken')],
      ([u, s]) => `- ${u} — ${s[0].urlDetail}. Cited by ${citedBy(s)}`,
    );
    section(
      'Redirected elsewhere',
      [...urlsOf(ss, 'redirected')],
      ([u, s]) => `- ${u} → ${s[0].finalUrl}. Cited by ${citedBy(s)}`,
    );
    const nf = ss.filter((s) => s.quoteVerdict === 'not-found');
    section('Quotes not found', nf, (s) =>
      [
        `- \`${s.termId}\` [${s.locale}] source ${s.n}, ${s.url}`,
        `  - quote: ${s.quote}`,
        s.window
          ? `  - nearest text on the page (${s.window.matched} characters match): …${s.window.text}…`
          : '  - nothing close on the page',
      ].join('\n'),
    );
    const un = ss.filter((s) => s.quoteVerdict === 'unverifiable');
    const reasons = {};
    for (const s of un) reasons[s.quoteReason] = (reasons[s.quoteReason] ?? 0) + 1;
    L.push(
      '### Quotes that could not be checked',
      '',
      un.length
        ? Object.entries(reasons)
            .map(([k, n]) => `- ${n} × ${k}`)
            .join('\n')
        : 'None.',
      '',
    );
    const byUrl = (list) => {
      const m = new Map();
      for (const x of list) m.set(x.url, [...(m.get(x.url) ?? []), x]);
      return [...m];
    };
    const loosely = ss.filter((s) => s.quoteMatch === 'loose');
    if (loosely.length) {
      L.push(
        '### Quotes found only after ignoring punctuation and spacing',
        '',
        'Same characters, different punctuation (a classical text printed with or without commas, a line break, a footnote mark). Worth one look, probably fine.',
        '',
        ...byUrl(loosely).map(([u, x]) => `- ${u}: ${citedBy(x)}`),
        '',
      );
    }
    const shortQ = ss.filter((s) => s.quoteVerdict === 'found' && isShortQuote(s.quote));
    if (shortQ.length) {
      L.push(
        '### Quotes found but very short (under 8 letters or 4 Chinese characters; weak evidence)',
        '',
        'A very short string can occur on any page of the same subject; finding it proves little.',
        '',
        ...shortQ.map((s) => `- \`${s.termId}\` [${s.locale}] "${s.quote}" ${s.url}`),
        '',
      );
    }
    section(
      'Blocked or timed-out URLs (unverifiable)',
      [...urlsOf(ss, 'blocked'), ...urlsOf(ss, 'timeout')],
      ([u, s]) => `- ${u} — ${s[0].urlDetail}. Cited by ${citedBy(s)}`,
    );
    section(
      'Terms whose URL sources are all blocked, broken or timed out',
      gt.filter((t) => t.unverifiedLocales.length),
      (t) => `- \`${t.termId}\` (${t.unverifiedLocales.join(', ')})`,
    );
    const hyg = ss.filter((s) => s.issues.length);
    section(
      'Missing or malformed `accessed`, and non-https URLs',
      hyg,
      (s) => `- \`${s.termId}\` [${s.locale}] source ${s.n}: ${s.issues.join(', ')} ${s.url}`,
    );
    section(
      'Terms with only Wikipedia or dictionary sources',
      gt.filter((t) => t.referenceLocales.length),
      (t) => `- \`${t.termId}\` (${t.referenceLocales.join(', ')})`,
    );
    const singles = gt.filter((t) => t.singleLocales.length);
    L.push(
      '### Terms with a single source',
      '',
      singles.length
        ? singles
            .map(
              (t) =>
                `\`${t.termId}\`${t.singleLocales.length < t.locales.length ? ` (${t.singleLocales.join(', ')})` : ''}`,
            )
            .join(', ')
        : 'None.',
      '',
    );
  }

  const blocked = new Map();
  for (const s of judged)
    if (s.url && (s.urlVerdict === 'blocked' || s.urlVerdict === 'timeout'))
      blocked.set(fetchKey(s.url), hostOf(s.url));
  const hosts = {};
  for (const h of blocked.values()) hosts[h] = (hosts[h] ?? 0) + 1;
  const unreadable = new Map();
  for (const s of judged) {
    if (s.url && s.urlVerdict === 'ok' && /not text/.test(s.urlDetail ?? ''))
      unreadable.set(fetchKey(s.url), s.urlDetail);
  }
  L.push('## Not checked', '');
  L.push(
    `- Blocked or timed-out pages: ${blocked.size} distinct URLs${
      Object.keys(hosts).length
        ? ` (${Object.entries(hosts)
            .sort((a, b) => b[1] - a[1])
            .map(([h, n]) => `${h} ${n}`)
            .join(', ')})`
        : ''
    }. Their quotes are "unverifiable", not failures; a person must open them.`,
    `- Pages that answer but are not text (nothing to search): ${unreadable.size ? [...unreadable].map(([u, d]) => `${u} (${d})`).join('; ') : 'none'}.`,
    "- archive.org item pages hold no book text: a quote cited to one is searched in the item's full-text file (`_djvu.txt`, OCR, so old spellings and line-break hyphens can differ from the quote).",
    '- A page that answers is not a page that supports the sentence. Only sources with a `quote` were compared with the page text; every other source needs the judgement pass.',
    '- A quote that is found occurs on the page, but this does not check that it sits in the passage the `cite` names.',
    '- Sources without a URL (books, the app\'s own pack files and code) are not reachable here. A page that is not text (a PDF) is "ok" but its quotes are unverifiable; a page with almost no text (script-rendered, an interstitial) counts as blocked.',
    '- Quotes are compared as written: width, quote marks, dashes, whitespace and case are normalised, Simplified and Traditional characters are not converted.',
    '- Rate: one request start per second per host, four requests at a time. A 429 or 5xx was not retried; run again with `--retry-unverified` to retry blocked and timed-out pages.',
    '',
  );
  return L.join('\n');
}

// ---------------------------------------------------------------------------------------------------------------------
// Command line

function usage(msg) {
  process.stderr.write(
    `${msg ? `${msg}\n` : ''}usage: node scripts/check-guide-citations.mjs [--guide <id>] [--cache <dir>] [--out <report.md>] [--json <file>] [--concurrency 1..4] [--retry-unverified]\n`,
  );
}

export async function main(argv) {
  let v;
  try {
    v = parseArgs({
      args: argv,
      strict: true,
      options: {
        guide: { type: 'string' },
        cache: { type: 'string' },
        out: { type: 'string' },
        json: { type: 'string' },
        concurrency: { type: 'string' },
        'retry-unverified': { type: 'boolean' },
      },
    }).values;
  } catch (err) {
    usage(err.message);
    return 2;
  }
  const concurrency = v.concurrency === undefined ? 4 : Number(v.concurrency);
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) {
    usage('--concurrency is a whole number from 1 to 4');
    return 2;
  }
  const cacheDir = resolve(v.cache ?? join(tmpdir(), 'seshatlas-citation-cache'));
  if (cacheDir === ROOT || cacheDir.startsWith(ROOT + sep)) {
    usage('--cache must be outside the repository');
    return 2;
  }
  const { guides, sources } = collectSources(GUIDES_DIR, v.guide);
  if (!guides.length) {
    usage(`no guide folder ${v.guide ? `"${v.guide}" ` : ''}in ${relative(ROOT, GUIDES_DIR)}`);
    return 2;
  }
  mkdirSync(cacheDir, { recursive: true });
  const log = (m) => process.stderr.write(`${m}\n`);
  const wanted = new Set(distinctUrls(sources).keys());
  for (const x of sources) if (x.quote && x.url && textUrlFor(x.url)) wanted.add(textUrlFor(x.url));
  const entries = await fetchAll([...wanted], {
    cacheDir,
    concurrency,
    retryUnverified: v['retry-unverified'],
    log,
  });
  const judged = judgeSources(sources, entries);
  const termIds = new Map(
    guides.map((g) => [g, new Set(judged.filter((s) => s.guide === g).map((s) => s.termId))]),
  );
  const statusFiles = existsSync(HANDOFFS_DIR)
    ? readdirSync(HANDOFFS_DIR)
        .filter((n) => /^(m83|m84b)-.*-status\.md$/.test(n))
        .sort()
        .map((name) => ({ name, text: readFileSync(join(HANDOFFS_DIR, name), 'utf8') }))
    : [];
  const terms = summariseTerms(judged, thinFlags(statusFiles, termIds));
  const report = renderReport({
    judged,
    terms,
    guides,
    generated: new Date().toISOString().slice(0, 10),
    options: { guide: v.guide },
  });
  if (v.out) writeFileSync(resolve(v.out), `${report}\n`);
  if (v.json) {
    const urls = {};
    for (const [u, e] of entries)
      urls[u] = {
        ...classifyFetch(e),
        status: e.status,
        finalUrl: e.finalUrl,
        fetchedAt: e.fetchedAt,
      };
    writeFileSync(
      resolve(v.json),
      `${JSON.stringify({ generated: new Date().toISOString(), guides, urls, sources: judged.map(({ window, ...s }) => ({ ...s, nearest: window?.text })), terms }, null, 2)}\n`,
    );
  }
  process.stdout.write(`${report}\n`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
