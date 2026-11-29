// The diagram engine is public from `@seshatlas/core/chartviz` (CP phase 3, ADR-0134 item 1), and the files that make it stay browser-safe.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as core from '../../index.js';
import * as chartviz from '../index.js';

describe('the chartviz barrel', () => {
  it('exports the engine, the review, the credit line and the closed lists the server and the web use', () => {
    for (const name of [
      'parseChartDiagram',
      'chartDiagramProblems',
      'buildDiagramScene',
      'evaluateDiagram',
      'diagramCreditLine',
      'diagramShareable',
      'diagramImportReview',
      'diagramPackSummary',
      'diagramAck',
      'diagramNameText',
      'derivedReadsPlace',
      'DiagramError',
      'DIAGRAM_LIMITS',
      'ART_LIMITS',
      'DIAGRAM_PROVIDERS',
      'DIAGRAM_RESPONSIBILITY_KEY',
      'CREDIT_USE',
      'CREDIT_WHAT',
      'packKindId',
      'packKindRow',
      'parsePackKind',
      'resolveKind',
    ])
      expect(typeof (chartviz as Record<string, unknown>)[name], name).not.toBe('undefined');
  });

  it('keeps the Feng Shui nameText apart from the diagram one', () => {
    expect(chartviz.nameText).not.toBe(chartviz.diagramNameText);
    expect(chartviz.diagramNameText({ en: 'Ring' }, 'en')).toBe('Ring');
  });

  it('the root of the core package exports the view schemas and the setting', () => {
    for (const name of ['DiagramPackSummary', 'DiagramImportReview', 'DiagramAck', 'ChartDiagrams'])
      expect(typeof (core as Record<string, unknown>)[name], name).not.toBe('undefined');
  });
});

describe('browser safety', () => {
  const here = import.meta.dirname;
  const sources = [
    ...readdirSync(here)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && f !== 'test-util.ts')
      .map((f) => join(here, f)),
    join(here, '../kinds.ts'),
    join(here, '../../guides/p2.ts'),
    join(here, '../../guides/p2-words.ts'),
    join(here, '../../api/views/diagram.ts'),
  ];
  it('no engine file imports a Node module or a browser global that is not there', () => {
    expect(sources.length).toBeGreaterThan(10);
    for (const file of sources) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/from\s+['"]node:/);
      expect(text, file).not.toMatch(/require\(/);
      expect(text, file).not.toMatch(/\bprocess\.|\bBuffer\b|\b__dirname\b/);
    }
  });
});
