// The Appendix B reading, rendered from fixtures/bundles/horseshoe-appendix-b, against the example in
// SPEC.md itself: headings in order, the authority clause verbatim, Draw table rows, and every section
// whose prose is not illustrative byte for byte.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { AUTHORITY_CLAUSE, HEADINGS } from './constants.js';
import { renderBundle } from './render.js';

const root = join(import.meta.dirname, '../../../..');
const spec = readFileSync(join(root, 'SPEC.md'), 'utf8');
const example = /## Appendix B[\s\S]*?````markdown\n([\s\S]*?)\n````/.exec(spec)?.[1] ?? '';
const fixture = parse(
  readFileSync(join(root, 'fixtures/bundles/horseshoe-appendix-b/input.yaml'), 'utf8'),
);
const result = renderBundle(fixture.input, fixture.options);
const ours = result.ok ? result.render.markdown : '';

const headings = (md: string) => md.split('\n').filter((l) => /^#{1,3} /.test(l));
/** Section body under a `## ` heading, up to the next `## ` heading. */
function sectionOf(md: string, heading: string): string {
  const start = md.indexOf(`\n${heading}\n`);
  if (start < 0) return '';
  const body = md.slice(start + heading.length + 2);
  const end = body.search(/\n## /);
  return (end < 0 ? body : body.slice(0, end)).trim();
}

describe('SPEC Appendix B', () => {
  it('is found in SPEC.md', () => {
    expect(example).toContain('# Reading 0192f3b2');
    expect(result.ok).toBe(true);
  });

  it('has the same headings in the same order (sections and card blocks)', () => {
    expect(headings(ours)).toEqual(headings(example));
  });

  it('carries the authority clause verbatim in Instructions', () => {
    expect(example).toContain(AUTHORITY_CLAUSE);
    expect(sectionOf(ours, HEADINGS.instructions).endsWith(AUTHORITY_CLAUSE)).toBe(true);
  });

  it('renders the Draw deck line and table rows exactly', () => {
    const lines = (md: string) =>
      sectionOf(md, HEADINGS.draw)
        .split('\n')
        .filter((l) => l.startsWith('|') || l.startsWith('Deck:'));
    expect(lines(ours)).toEqual(lines(example));
    expect(lines(ours)).toHaveLength(10);
  });

  it.each([
    HEADINGS.instructions,
    HEADINGS.question,
    HEADINGS.querent,
    HEADINGS.entities,
    HEADINGS.related,
    HEADINGS.calendar,
    HEADINGS.attachments,
    HEADINGS.output,
  ])('renders %s byte for byte', (heading) => {
    expect(sectionOf(ours, heading)).toBe(sectionOf(example, heading));
  });

  it('starts Method facts with the example sentence', () => {
    expect(sectionOf(ours, HEADINGS.facts).startsWith(sectionOf(example, HEADINGS.facts))).toBe(
      true,
    );
  });

  it('tags meaning fields with their provenance', () => {
    const meanings = sectionOf(ours, HEADINGS.meanings);
    for (const line of sectionOf(example, HEADINGS.meanings).split('\n'))
      if (
        line.startsWith('- Keywords:') ||
        line.startsWith('- Upright:') ||
        line.startsWith('- Reversed:')
      )
        expect(meanings).toContain(line);
    expect(meanings).toContain('[overlay:kwongtn/rws-personal]');
  });
});
