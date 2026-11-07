// P7 and P10 for guide packs (SPEC §6.10, ADR-0079). Guide text is reference content, not the record: it is never
// added to a bundle, an export, a statistic or any MCP response, nothing reads which terms a person opens, and there
// is no write path to it from MCP. These checks are structural: the code that builds bundles, exports and MCP
// answers must not even import the guide modules, and the MCP surface has no guide tool or resource.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { RESOURCE_TEMPLATES, TOOLS } from '@seshatlas/mcp';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
const CORE = join(SRC, '../../../packages/core/src');
const MCP_PKG = join(SRC, '../../../packages/mcp/src');

/** Where bundles, exports, redaction, statistics and MCP answers are made. */
const GUARDED = [
  join(CORE, 'bundle'),
  join(CORE, 'redaction'),
  join(CORE, 'trailer'),
  join(CORE, 'prompts'),
  join(CORE, 'stats'),
  join(SRC, 'llm'),
  join(SRC, 'mcp'),
  join(SRC, 'oauth'),
  join(SRC, 'stats'),
  MCP_PKG,
];

/** Imports of the guide modules, their symbols, their routes and the setting. */
const GUIDE_REFERENCE =
  /from\s+['"][^'"]*\/guides\/|\bLoadedGuide\b|\bmergeGuides\b|\bmarkdownFindings\b|\bp2Findings\b|\bguideHandlers\b|\bguide_packs\b|ofKind\(\s*['"]guide['"]\s*\)|\/api\/guides|\bGuide(?:Scope|Terms|Background)View\b|\bGuide(?:Summary|List)\b/;

function sources(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((p) => join(dir, p))
    .filter((p) => p.endsWith('.ts') && !p.endsWith('.test.ts') && statSync(p).isFile());
}

describe('guide text stays out of bundles, exports and MCP (P7)', () => {
  it('guards the folders it means to', () => {
    for (const dir of GUARDED) expect(sources(dir).length, dir).toBeGreaterThan(0);
  });

  it('no file there imports the guide modules or names a guide route, symbol or setting', () => {
    const hits = GUARDED.flatMap(sources).filter((f) =>
      GUIDE_REFERENCE.test(readFileSync(f, 'utf8')),
    );
    expect(hits).toEqual([]);
  });

  it('the pattern itself finds what it should', () => {
    for (const bad of [
      "import { mergeGuides } from '../guides/merge.js';",
      "const g = app.packs.ofKind('guide');",
      "fetch('/api/guides/scopes/tarot')",
      'settings.guide_packs',
      'type X = LoadedGuide;',
    ])
      expect(GUIDE_REFERENCE.test(bad), bad).toBe(true);
    expect(
      GUIDE_REFERENCE.test("import { x } from '../packs/routes.js'; // the DATA_MODEL_GUIDE text"),
    ).toBe(false);
  });
});

describe('MCP has no guide tool, resource or write path (P7, P10)', () => {
  it('no tool, resource template or prompt is about guides', () => {
    const names = [
      ...TOOLS.map((t) => t.name),
      ...RESOURCE_TEMPLATES.flatMap((r) => [r.name, r.kind, r.uriTemplate]),
    ];
    expect(names.filter((n) => /guide|glossary|background/i.test(n))).toEqual([]);
  });

  it('the only write tool is the pending interpretation', () => {
    expect(TOOLS.filter((t) => t.writes).map((t) => t.name)).toEqual(['add_interpretation']);
  });
});
