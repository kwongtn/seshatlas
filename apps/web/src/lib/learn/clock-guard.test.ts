// The kit's guards (plan 5.5, 8): the real clock is the ONLY reader of the system time in this folder, nothing here talks to
// the network or asks for a location, no `{@html}`, and nothing imports a chart engine or the ephemeris. Source scans, like the
// P1 guard (`corepack pnpm guard`), which covers randomness for this folder as for the rest and must stay green.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = import.meta.dirname;
const SELF = 'clock-guard.test.ts';

/** Source text without comments (a comment may name what the code must not do). Good enough for a tripwire, not a parser. */
function code(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const CLOCK_READS = [
  /\bDate\.now\b/,
  /\bnew\s+Date\b/,
  /\bperformance\.now\b/,
  /\bDate\s*\(/,
  /\bperformance\s*\[/,
];
const ELSEWHERE = [
  {
    name: 'a network call',
    re: /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bsendBeacon\b|\bEventSource\b/,
  },
  { name: 'geolocation', re: /\bgeolocation\b|\bwatchPosition\b/ },
  { name: '{@html}', re: /\{@html\b/ },
  {
    name: 'browser storage',
    re: /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|\bdocument\.cookie\b/,
  },
  {
    name: 'a chart engine or the ephemeris',
    re: /from\s+['"](?:iztro|lunar-typescript|sweph|astronomy-engine)['"]/,
  },
];

/** The one file of a lab that may do what the rule forbids elsewhere (the Western lab's window client is the lab's only network file). */
const ALLOWED: Record<string, readonly string[]> = {
  'a network call': [
    'western/window-client.ts',
    'ziwei/flow-client.ts',
    'bazi/flow-client.ts',
    // The shell reads a stored birth with one GET (`cache: 'no-store'`), through the typed client (see shell/shell-guard.test.ts).
    'shell/person.svelte.ts',
  ],
  // The two tests that PROVE the shell keeps nothing have to name the places where a thing could be kept.
  'browser storage': ['shell/person.svelte.test.ts', 'shell/shell-guard.test.ts'],
};

function files(dir = DIR): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(join(dir, e.name))
      : /\.(?:ts|svelte)$/.test(e.name)
        ? [join(dir, e.name)]
        : [],
  );
}

const sources = files().map((file) => ({
  file,
  name: file.slice(DIR.length + 1),
  text: readFileSync(file, 'utf8'),
}));

describe('the kit reads the time through the clock service only', () => {
  it('scans the whole folder (so the guard cannot pass by finding nothing)', () => {
    expect(sources.length).toBeGreaterThan(25);
    expect(sources.map((s) => s.name)).toContain('clock.ts');
    expect(sources.some((s) => s.name.endsWith('.svelte'))).toBe(true);
  });

  it('no file but clock.ts reads Date.now, new Date, Date() or performance.now, tests included', () => {
    const found = sources
      .filter((s) => s.name !== 'clock.ts' && s.name !== SELF)
      .flatMap((s) =>
        CLOCK_READS.filter((re) => re.test(code(s.text))).map((re) => `${s.name}: ${re}`),
      );
    expect(found).toEqual([]);
  });

  it('the real clock is a reader (the guard looks at the right thing)', () => {
    const clock = sources.find((s) => s.name === 'clock.ts');
    expect(clock && CLOCK_READS.some((re) => re.test(code(clock.text)))).toBe(true);
  });

  it('the scan sees a violation when there is one', () => {
    for (const bad of [
      'const t = Date.now();',
      'const d = new Date();',
      'performance.now()',
      'Date ()',
      'x = performance["now"]()',
    ])
      expect(
        CLOCK_READS.some((re) => re.test(code(bad))),
        bad,
      ).toBe(true);
    expect(
      CLOCK_READS.some((re) => re.test(code('// Date.now() is read by the clock\nconst a = 1;'))),
    ).toBe(false);
    expect(CLOCK_READS.some((re) => re.test(code('<!-- new Date() -->')))).toBe(false);
  });
});

describe('the test-only harness cannot reach the app', () => {
  it('nothing outside the harness folder refers to it (the e2e spec also scans the production build for its marker)', () => {
    const src = join(DIR, '../..');
    const refs = files(src)
      .filter((f) => !f.startsWith(join(DIR, 'harness')) && !f.endsWith(SELF))
      .filter((f) => /learn\/harness|from\s+['"]\.\/harness\//.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(src.length + 1));
    expect(refs).toEqual([]);
  });
});

describe('nothing in the kit leaves the machine or draws a chart', () => {
  for (const { name, re } of ELSEWHERE) {
    it(`no ${name}`, () => {
      const found = sources
        .filter((s) => s.name !== SELF && !ALLOWED[name]?.includes(s.name) && re.test(code(s.text)))
        .map((s) => s.name);
      expect(found).toEqual([]);
    });
  }

  it("imports from core, if any, are type-only (the kit's own sources, at the top of the folder; a test may use the P2 lint; each lab has its own folder and guard)", () => {
    const value = sources
      .filter((s) => !/\.test\.ts$/.test(s.name) && !s.name.includes('/'))
      .filter((s) => /import\s+(?!type\b)[^;]*from\s+['"]@seshatlas\/core/.test(code(s.text)))
      .map((s) => s.name);
    expect(value).toEqual([]);
  });
});
