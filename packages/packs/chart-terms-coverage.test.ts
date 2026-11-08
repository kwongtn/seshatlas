// Which marks of the chart pictures a beginner gets an (i) for, measured on the repository (ADR-0085, M8.4c). Every id a picture can carry
// (`CHART_TERMS`, docs/CHART-TERMS.md) has text of its own in the built-in guide that serves its namespace, or a group term (`chartTermFallback`)
// that has text, or it is named in KNOWN_NO_TEXT below with a one-word reason. The test fails on a gap that is not named AND on a named gap
// that now has text, so the list cannot go stale. docs/CHART-TERMS.md prints the same verdict per id, and this file keeps it identical:
// run it with UPDATE_CHART_TERMS_DOC=1 to rewrite the column after a guide changes.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CHART_TERM_KINDS,
  CHART_TERMS,
  chartTermFallback,
  termNamespace,
} from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { guidesDir } from './index';

/** Ids with neither text of their own nor a group term. Each is a gap a person sees: that mark draws no (i). One word says why. */
const KNOWN_NO_TEXT: readonly (readonly [id: string, reason: string])[] = [];

interface Guide {
  scope: string;
  namespaces: string[];
  locales: string[];
  terms: Map<string, Set<string>>;
}
const yamlOf = (path: string) => parse(readFileSync(path, 'utf8')) as Record<string, unknown>;

/** Every built-in guide: its scope, its namespaces and, per locale file, the ids that have a non-empty `short`. */
function builtInGuides(): Guide[] {
  return readdirSync(guidesDir)
    .filter((d) => statSync(join(guidesDir, d)).isDirectory())
    .sort()
    .map((id) => {
      const manifest = yamlOf(join(guidesDir, id, 'guide.yaml'));
      const locales = manifest.locales as string[];
      const terms = new Map<string, Set<string>>();
      for (const locale of locales) {
        const doc = yamlOf(join(guidesDir, id, 'terms', `${locale}.yaml`));
        const have = Object.entries((doc.terms ?? {}) as Record<string, { short?: string }>)
          .filter(([, v]) => typeof v.short === 'string' && v.short.trim() !== '')
          .map(([k]) => k);
        terms.set(locale, new Set(have));
      }
      return {
        scope: manifest.scope as string,
        namespaces: (manifest.namespaces as string[] | undefined) ?? [manifest.scope as string],
        locales,
        terms,
      };
    });
}
const GUIDES = builtInGuides();

/** The text of an id: the built-in guide that lists its namespace defines it in every language the guide ships. */
const hasText = (id: string): boolean => {
  const owners = GUIDES.filter((g) => g.namespaces.includes(termNamespace(id)));
  return owners.some((g) => g.locales.every((l) => g.terms.get(l)?.has(id)));
};

type Verdict = { kind: 'own' } | { kind: 'group'; group: string } | { kind: 'none' };
function verdict(id: string): Verdict {
  if (hasText(id)) return { kind: 'own' };
  const group = chartTermFallback(id);
  return group !== undefined && hasText(group) ? { kind: 'group', group } : { kind: 'none' };
}
const cell = (v: Verdict) => (v.kind === 'group' ? `group: \`${v.group}\`` : v.kind);

const ALL = [...new Set(CHART_TERM_KINDS.flatMap((k) => CHART_TERMS[k].map((t) => t.id)))];

describe('chart term coverage by the built-in guides', () => {
  it('serves the namespaces of the closed list from exactly one built-in guide each', () => {
    for (const ns of new Set(ALL.map(termNamespace)))
      expect(
        GUIDES.filter((g) => g.namespaces.includes(ns)).map((g) => g.scope),
        ns,
      ).toHaveLength(1);
  });

  it('leaves no id without text of its own or a group, except the named gaps', () => {
    const named = new Set(KNOWN_NO_TEXT.map(([id]) => id));
    const gaps = ALL.filter((id) => verdict(id).kind === 'none');
    expect(
      gaps.filter((id) => !named.has(id)),
      'a mark with no (i): write its term, give it a group, or name it in KNOWN_NO_TEXT',
    ).toEqual([]);
    expect(
      [...named].filter((id) => !gaps.includes(id)),
      'named as a gap but now has text: remove it from KNOWN_NO_TEXT',
    ).toEqual([]);
    for (const [id, reason] of KNOWN_NO_TEXT) {
      expect(ALL, id).toContain(id);
      expect(reason, id).toMatch(/^[a-z-]+$/);
    }
  });

  it('points every group at a term that has text, in every language of its guide', () => {
    for (const id of ALL) {
      const group = chartTermFallback(id);
      if (group !== undefined) expect(hasText(group), `${id} -> ${group}`).toBe(true);
    }
  });

  it('prints the verdict of every id in docs/CHART-TERMS.md, identical to this measure', () => {
    const file = join(import.meta.dirname, '../../docs/CHART-TERMS.md');
    const doc = readFileSync(file, 'utf8');
    const next = doc
      .split('\n')
      .map((line) => {
        if (
          line === '| Term id | What it names | Scene node |' ||
          line === '| Term id | Text | What it names | Scene node |'
        )
          return '| Term id | Text | What it names | Scene node |';
        if (line === '| --- | --- | --- |' || line === '| --- | --- | --- | --- |')
          return '| --- | --- | --- | --- |';
        const row = /^\| (`([^`:]+:[^`]+)`) \| (?:(?:own|none|group: `[^`]+`) \| )?(.*)$/.exec(
          line,
        );
        return row ? `| ${row[1]} | ${cell(verdict(row[2] as string))} | ${row[3]}` : line;
      })
      .join('\n');
    if (process.env.UPDATE_CHART_TERMS_DOC === '1') writeFileSync(file, next);
    else expect(next, 'run with UPDATE_CHART_TERMS_DOC=1 to rewrite the Text column').toBe(doc);
  });
});
