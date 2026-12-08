// Architecture guards for the MCP surface (P1: nothing draws, shuffles or picks; P10: an agent's text is
// pending until the person accepts it). Names, titles and descriptions of everything the server publishes
// are checked against a deny-list, so is every exported symbol of the MCP and OAuth code, and the one
// write is pinned to an INSERT of a pending interpretation.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initialInterpretationStatus } from '@seshatlas/core';
import * as published from '@seshatlas/mcp';
import {
  DATA_MODEL_GUIDE,
  POLICY_TEXT,
  RESOURCE_TEMPLATES,
  SERVER_INSTRUCTIONS,
  TOOLS,
} from '@seshatlas/mcp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { type TestServer, testServer } from '../test/harness.js';
import { ALL_GRANTABLE, modern, pinClock, result, tokenWith } from './fixtures-a.js';
import { rpc } from './testing.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const SERVER_MCP = HERE;
const SERVER_OAUTH = join(HERE, '../oauth');
const PACKAGE_MCP = join(HERE, '../../../../packages/mcp/src');

/** Words no tool, prompt, resource or argument may be named after: P1 and P10. */
const BAD_NAME =
  /draw|shuffle|pick|random|cast|toss|flip|suggest|select_card|accept|reject|approve|status/i;
/** Verb forms of drawing; the noun "the draw" (the user's recorded draw) is stripped first. */
const DRAW_VERB =
  /\b(draws?|drawing|drawn|shuffle[sd]?|shuffling|randomi[sz]e[sd]?|picks?|picked|picking)\b/i;
const NEGATION = /\b(do not|don't|never|no tool|cannot|can't|not|no)\b/i;
const NOUN_DRAW = /\b(the draw|draw section)\b/gi;

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
/** Sentences that talk about drawing, shuffling or picking without saying that the server does not. */
function unnegated(text: string): string[] {
  return sentences(text).filter(
    (s) => DRAW_VERB.test(s.replace(NOUN_DRAW, '')) && !NEGATION.test(s),
  );
}
/** The literal deny pattern from the brief. */
const DRAW_BEFORE_CARD = /\b(draw|shuffle|randomi[sz]e|pick)\b[^.]*\bcard/i;

/** `getDrawnCard` -> ['get', 'drawn', 'card']; `pick_one` -> ['pick', 'one']. */
const words = (id: string) =>
  id
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
const BANNED_WORDS = new Set([
  'draw',
  'draws',
  'shuffle',
  'shuffles',
  'shuffled',
  'pick',
  'picks',
  'random',
  'randomize',
  'randomise',
]);
const bannedIn = (id: string) => words(id).filter((w) => BANNED_WORDS.has(w));

function exportsOf(src: string): string[] {
  const names: string[] = [];
  for (const m of src.matchAll(
    /^export\s+(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum|abstract class)\s+(\w+)/gm,
  ))
    names.push(m[1] as string);
  for (const m of src.matchAll(/^export\s*(?:type\s*)?\{([^}]*)\}/gm))
    for (const part of (m[1] as string).split(','))
      names.push(
        part
          .split(/\s+as\s+/)
          .pop()
          ?.trim() ?? '',
      );
  return names.filter(Boolean);
}
const sourceFiles = (dir: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => ({ file: join(dir, f), src: readFileSync(join(dir, f), 'utf8') }));

let srv: TestServer;
let tok: string;

interface Listed {
  name: string;
  title?: string;
  description?: string;
  inputSchema: { properties?: Record<string, { description?: string }> };
}
interface Surface {
  label: string;
  texts: { where: string; text: string }[];
  names: { where: string; name: string }[];
}
const surface: Surface[] = [];

beforeAll(async () => {
  pinClock();
  srv = await testServer();
  await srv.client.setup();
  tok = (await tokenWith(srv.client, ALL_GRANTABLE)).token;
  // Everything a client can read about the server, in both eras.
  const live: Surface[] = [];
  for (const era of ['legacy', 'modern'] as const) {
    const call = (method: string) =>
      era === 'legacy' ? rpc(srv.app, tok, method) : modern(srv, tok, method);
    const tools = result<{ tools: Listed[] }>(await call('tools/list')).tools;
    const prompts = result<{
      prompts: {
        name: string;
        title?: string;
        description?: string;
        arguments?: { name: string; description?: string }[];
      }[];
    }>(await call('prompts/list')).prompts;
    const templates = result<{
      resourceTemplates: {
        name: string;
        title?: string;
        description?: string;
        uriTemplate: string;
      }[];
    }>(await call('resources/templates/list')).resourceTemplates;
    const s: Surface = { label: era, texts: [], names: [] };
    for (const t of tools) {
      s.names.push({ where: `${era} tool`, name: t.name });
      s.texts.push(
        { where: `${era} ${t.name} title`, text: t.title ?? '' },
        { where: `${era} ${t.name} description`, text: t.description ?? '' },
      );
      for (const [p, v] of Object.entries(t.inputSchema.properties ?? {})) {
        s.names.push({ where: `${era} ${t.name} argument`, name: p });
        s.texts.push({ where: `${era} ${t.name}.${p}`, text: v.description ?? '' });
      }
    }
    for (const p of prompts) {
      s.names.push({ where: `${era} prompt`, name: p.name });
      s.texts.push({
        where: `${era} prompt ${p.name}`,
        text: `${p.title ?? ''}\n${p.description ?? ''}`,
      });
      for (const a of p.arguments ?? []) {
        s.names.push({ where: `${era} prompt ${p.name} argument`, name: a.name });
        s.texts.push({ where: `${era} prompt ${p.name}.${a.name}`, text: a.description ?? '' });
      }
    }
    for (const r of templates) {
      s.names.push(
        { where: `${era} resource template`, name: r.name },
        { where: `${era} resource uri`, name: r.uriTemplate },
      );
      s.texts.push({
        where: `${era} resource ${r.name}`,
        text: `${r.title ?? ''}\n${r.description ?? ''}`,
      });
    }
    live.push(s);
  }
  const init = await rpc(srv.app, tok, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 't', version: '1' },
  });
  const disc = await modern(srv, tok, 'server/discover');
  live.push({
    label: 'instructions',
    names: [],
    texts: [
      {
        where: 'initialize instructions',
        text: result<{ instructions: string }>(init).instructions,
      },
      {
        where: 'server/discover instructions',
        text: result<{ instructions: string }>(disc).instructions,
      },
    ],
  });
  surface.push(...live);
}, 60_000);
afterAll(async () => {
  vi.useRealTimers();
  await srv.close();
});

describe('the detector bites', () => {
  it('flags names and sentences that would draw, shuffle or pick', () => {
    for (const n of [
      'draw_card',
      'shuffle_deck',
      'pick_card',
      'random_card',
      'cast_hexagram',
      'toss_coins',
      'flip_card',
      'suggest_spread',
      'select_card',
      'accept_interpretation',
      'reject_interpretation',
      'approve',
      'set_status',
    ])
      expect(BAD_NAME.test(n), n).toBe(true);
    for (const n of [
      'get_reading',
      'add_interpretation',
      'search_readings',
      'list_open_predictions',
      'get_statistics',
      'get_context_bundle',
    ])
      expect(BAD_NAME.test(n), n).toBe(false);
    expect(unnegated('Draws a card for the user.')).not.toEqual([]);
    expect(unnegated('Picks the best spread at random.')).not.toEqual([]);
    expect(unnegated('Shuffles the deck before use.')).not.toEqual([]);
    expect(unnegated('Randomise the order of the cards.')).not.toEqual([]);
    expect(unnegated('It never draws cards. Do not simulate a draw.')).toEqual([]);
    expect(unnegated('The Draw section is the complete record of the draw.')).toEqual([]);
    expect(DRAW_BEFORE_CARD.test('Draw a card at random.')).toBe(true);
    expect(bannedIn('pickRandomCard')).toEqual(['pick', 'random']);
    expect(bannedIn('SERVER_INSTRUCTIONS')).toEqual([]);
    expect(bannedIn('drawCard')).toEqual(['draw']);
    expect(
      exportsOf(
        'export async function shuffleDeck() {}\nexport const a = 1;\nexport { x as pickOne, y };',
      ),
    ).toEqual(['shuffleDeck', 'a', 'pickOne', 'y']);
  });
});

describe('published names and descriptions (packages/mcp)', () => {
  it('names no tool, argument, resource or prompt after drawing, casting, accepting or status', () => {
    for (const t of TOOLS) {
      expect(BAD_NAME.test(t.name), t.name).toBe(false);
      for (const p of Object.keys(t.input.shape))
        expect(BAD_NAME.test(p), `${t.name}.${p}`).toBe(false);
    }
    for (const r of RESOURCE_TEMPLATES) {
      expect(BAD_NAME.test(r.name), r.name).toBe(false);
      expect(BAD_NAME.test(r.uriTemplate), r.uriTemplate).toBe(false);
    }
  });

  it('describes no tool as drawing, shuffling or picking a card, except to say it does not', () => {
    for (const t of TOOLS) {
      for (const text of [t.title, t.description]) {
        for (const s of sentences(text)) {
          if (!DRAW_BEFORE_CARD.test(s)) continue;
          // The one sentence allowed to match the literal pattern: it names "the draw" as the recorded noun.
          const noun =
            t.name === 'get_context_bundle' &&
            s.startsWith('Renders the context bundle') &&
            !DRAW_VERB.test(s.replace(NOUN_DRAW, ''));
          expect(noun || NEGATION.test(s), `${t.name}: ${s}`).toBe(true);
        }
      }
      expect(unnegated(`${t.title}\n${t.description}`), t.name).toEqual([]);
    }
    for (const [label, text] of [
      ['SERVER_INSTRUCTIONS', SERVER_INSTRUCTIONS],
      ['DATA_MODEL_GUIDE', DATA_MODEL_GUIDE],
      ['POLICY_TEXT', POLICY_TEXT],
    ] as const)
      expect(unnegated(text), label).toEqual([]);
    // Every mention in the instructions is a refusal.
    const mentions = sentences(SERVER_INSTRUCTIONS).filter((s) =>
      DRAW_VERB.test(s.replace(NOUN_DRAW, '')),
    );
    expect(mentions.length).toBeGreaterThan(0);
    for (const s of mentions) expect(NEGATION.test(s), s).toBe(true);
  });

  it('exposes only the 16 tools and one write', () => {
    expect(TOOLS).toHaveLength(16);
    expect(TOOLS.filter((t) => t.writes).map((t) => t.name)).toEqual(['add_interpretation']);
    expect(
      TOOLS.filter((t) => (t.scopes as readonly string[]).includes('interpretations:write')).map(
        (t) => t.name,
      ),
    ).toEqual(['add_interpretation']);
    // Scopes that the v1 server never grants are not required by any tool.
    for (const t of TOOLS)
      for (const s of t.scopes) expect(['readings:write', 'followups:write']).not.toContain(s);
    // add_interpretation cannot choose its own fate: no status, channel, rating, author kind or id.
    const input = Object.keys(
      TOOLS.find((t) => t.name === 'add_interpretation')?.input.shape ?? {},
    );
    expect(input.sort()).toEqual(
      ['author', 'bundle_hash', 'body_markdown', 'language', 'reading_id', 'structured'].sort(),
    );
  });
});

describe('the live server', () => {
  it('serves exactly the names, titles and descriptions of packages/mcp in both eras', () => {
    const want = TOOLS.map((t) => [t.name, t.title, t.description]);
    expect(surface.length).toBe(3);
    for (const s of surface.filter((x) => x.label !== 'instructions')) {
      const names = s.names.filter((n) => n.where.endsWith('tool')).map((n) => n.name);
      expect(names, s.label).toEqual(TOOLS.map((t) => t.name));
      for (const [name, title, description] of want) {
        expect(
          s.texts.find((t) => t.where === `${s.label} ${name} title`)?.text,
          `${s.label} ${name}`,
        ).toBe(title);
        expect(
          s.texts.find((t) => t.where === `${s.label} ${name} description`)?.text,
          `${s.label} ${name}`,
        ).toBe(description);
      }
    }
  });

  it('names nothing after drawing, casting, accepting or status', () => {
    for (const s of surface)
      for (const n of s.names) expect(BAD_NAME.test(n.name), `${n.where}: ${n.name}`).toBe(false);
  });

  it('says nothing about drawing, shuffling or picking that is not a refusal', () => {
    for (const s of surface)
      for (const t of s.texts) expect(unnegated(t.text), t.where).toEqual([]);
  });
});

describe('exported symbols', () => {
  it('has no exported name with draw, shuffle, pick or random in it', () => {
    // Runtime exports of the published package, then every export declaration in the source trees.
    for (const name of Object.keys(published))
      expect(bannedIn(name), `@seshatlas/mcp ${name}`).toEqual([]);
    const trees = [PACKAGE_MCP, SERVER_MCP, SERVER_OAUTH];
    let seen = 0;
    for (const dir of trees)
      for (const { file, src } of sourceFiles(dir))
        for (const name of exportsOf(src)) {
          seen++;
          expect(bannedIn(name), `${file}: export ${name}`).toEqual([]);
        }
    expect(seen).toBeGreaterThan(100); // the scan really read the code
    // The barrel re-exports the three surface files and nothing that draws.
    expect(Object.keys(published).sort()).toEqual(
      expect.arrayContaining([
        'DATA_MODEL_GUIDE',
        'POLICY_TEXT',
        'RESOURCE_TEMPLATES',
        'SERVER_INSTRUCTIONS',
        'TOOLS',
        'TOOL_NAMES',
        'parseResourceUri',
        'toolSpec',
      ]),
    );
  });

  it('has no source file in the server MCP or OAuth code named after drawing, shuffling or picking', () => {
    for (const dir of [PACKAGE_MCP, SERVER_MCP, SERVER_OAUTH])
      for (const f of readdirSync(dir)) expect(bannedIn(f.replace(/\.[^.]+$/, '')), f).toEqual([]);
  });
});

/** The index of the parenthesis that closes the one at `open`, or -1; strings and comments are skipped. */
function closing(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (ch === '/' && src[i + 1] === '/') {
      i = src.indexOf('\n', i);
      if (i < 0) return -1;
    } else if (ch === '/' && src[i + 1] === '*') {
      i = src.indexOf('*/', i + 2);
      if (i < 0) return -1;
      i++;
    } else if (ch === "'" || ch === '"' || ch === '`') {
      for (i++; i < src.length && src[i] !== ch; i++) {
        if (src[i] === '\\') i++;
      }
    } else if (ch === '(') {
      depth++;
    } else if (ch === ')' && --depth === 0) {
      return i;
    }
  }
  return -1;
}

describe('the one write', () => {
  const tools = sourceFiles(SERVER_MCP).filter((f) => /\/tools-[a-z]+\.ts$/.test(f.file));
  const readings = tools.find((f) => f.file.endsWith('tools-readings.ts'))?.src ?? '';
  /** The `(` of the one `exec(` in the tool files (M11: every write runs through `db.exec`). */
  const execOpen = readings.indexOf('.exec(') + '.exec'.length;

  it('is a single INSERT into interpretations, and no tool body updates or deletes anything', () => {
    expect(tools.map((t) => t.file.split('/').pop()).sort()).toEqual([
      'tools-entities.ts',
      'tools-packs.ts',
      'tools-readings.ts',
    ]);
    const inserts = tools.flatMap((t) =>
      [...t.src.matchAll(/\.insert\((\w+)\)/g)].map((m) => `${t.file.split('/').pop()}:${m[1]}`),
    );
    expect(inserts).toEqual(['tools-readings.ts:interpretations']);
    // exactly one statement is executed for its effect, and what it executes is that insert
    const execs = tools.flatMap((t) =>
      [...t.src.matchAll(/\.exec\(/g)].map(() => t.file.split('/').pop()),
    );
    expect(execs).toEqual(['tools-readings.ts']);
    const insertAt = readings.indexOf('.insert(interpretations)');
    expect(insertAt).toBeGreaterThan(execOpen);
    expect(insertAt).toBeLessThan(closing(readings, execOpen));
    for (const t of tools) {
      expect(t.src, t.file).not.toMatch(/\.(update|delete)\(/);
      expect(t.src, t.file).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b\s+(INTO|FROM|\w+\s+SET)/i);
      // no raw or transactional write path beside the one exec
      expect(t.src, t.file).not.toMatch(
        /rawExec\(|sqliteClient\(|\$client|\.prepare\(|\.tx\(|\.transaction\(/,
      );
    }
    // The server module and the context hold no write of their own; the ExportRecord and audit helpers do.
    for (const f of sourceFiles(SERVER_MCP).filter((f) =>
      /\/(server|ctx|http|visibility)\.ts$/.test(f.file),
    ))
      expect(f.src, f.file).not.toMatch(/\.(insert|update|delete)\(/);
  });

  it('stores the proposal as pending and never names the accepted status', () => {
    const statement = readings.slice(
      readings.indexOf('.insert(interpretations)'),
      closing(readings, execOpen),
    );
    // The slice covers the whole statement, so the checks below mean something.
    expect(statement).toContain("author_type: 'llm'");
    expect(statement).toContain('deleted_at: null');
    expect(statement).toMatch(/status:\s*initialInterpretationStatus\('mcp'\)/);
    expect(statement).not.toMatch(/accepted/);
    expect(statement).toMatch(/channel:\s*'mcp'/);
    expect(statement).toMatch(/status_changed_at:\s*null/);
    expect(initialInterpretationStatus('mcp')).toBe('pending'); // what that call returns for the channel
    for (const t of tools) expect(t.src, t.file).not.toMatch(/['"`]accepted['"`]/);
  });

  it('is not wired to the code that accepts or rejects a proposal', () => {
    for (const f of sourceFiles(SERVER_MCP).filter((f) =>
      /\/(tools-[a-z]+|server|ctx|disclose|http)\.ts$/.test(f.file),
    )) {
      const imports = [...f.src.matchAll(/^import[^;]*?from\s+'([^']+)'/gms)].map(
        (m) => m[1] as string,
      );
      expect(
        imports.filter((i) => /queue|accept|reject/i.test(i)),
        f.file,
      ).toEqual([]);
    }
  });
});
