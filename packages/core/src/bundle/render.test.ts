import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { Trailer } from '../domain/trailer.js';
import { extractTrailer } from '../trailer/extract.js';
import {
  AUTHORITY_CLAUSE,
  BUNDLE_RENDERER_VERSION,
  HEADINGS,
  TRAILER_REQUEST,
} from './constants.js';
import { renderTarotFacts, tarotFacts } from './facts.js';
import type { BundleInput, BundlePlacement, RenderOptions } from './input.js';
import { bundleHash, effectiveToggles, exportContent, renderBundle } from './render.js';

const root = join(import.meta.dirname, '../../../..');
const fixture = (name: string) =>
  parse(readFileSync(join(root, 'fixtures/bundles', name, 'input.yaml'), 'utf8')) as {
    input: BundleInput;
    options: RenderOptions;
  };
const base = () => structuredClone(fixture('horseshoe-appendix-b').input);

function md(input: BundleInput, options: RenderOptions = {}): string {
  const r = renderBundle(input, options);
  if (!r.ok) throw new Error(r.message);
  return r.render.markdown;
}
const sections = (text: string) => text.split('\n').filter((l) => l.startsWith('## '));

describe('variants (SPEC §10.1)', () => {
  it('full has every section the data supports, in the fixed order', () => {
    expect(sections(md(base()))).toEqual([
      HEADINGS.instructions,
      HEADINGS.question,
      HEADINGS.draw,
      HEADINGS.spread,
      HEADINGS.meanings,
      HEADINGS.facts,
      HEADINGS.querent,
      HEADINGS.entities,
      HEADINGS.related,
      HEADINGS.calendar,
      HEADINGS.attachments,
      HEADINGS.output,
    ]);
  });

  it('minimal: question, draw and position names only', () => {
    const text = md(base(), { variant: 'minimal' });
    expect(sections(text)).toEqual([
      HEADINGS.instructions,
      HEADINGS.question,
      HEADINGS.draw,
      HEADINGS.output,
    ]);
    expect(text).toContain(
      '| 1 | 过去 (Past) | 星币八 (Eight of Pentacles) | 正位 (upright) | 1 |',
    );
    expect(text).not.toContain('Keywords');
  });

  it('continue: recap, previous interpretation and the new question', () => {
    const input = base();
    input.previous = {
      id: '0192f3b3-0000-7000-8000-000000000001',
      created_at: '2026-10-31T18:05:00+08:00',
      author: {
        type: 'llm',
        name: 'Claude',
        provider: 'anthropic',
        model: 'claude-fable-5-1',
        client_id: null,
      },
      body_markdown: 'A staged beta is favoured.\n\nRun a closed beta first.',
      summary: 'A staged beta is favoured.',
    };
    const text = md(input, { variant: 'continue', question: 'What if the migration slips again?' });
    expect(sections(text)).toEqual([
      HEADINGS.instructions,
      HEADINGS.question,
      HEADINGS.draw,
      HEADINGS.previous,
      HEADINGS.followup,
      HEADINGS.output,
    ]);
    expect(text).toContain(
      'By Claude (anthropic/claude-fable-5-1), 2026-10-31.\n\n> A staged beta is favoured.\n>\n> Run a closed beta first.',
    );
    expect(text).toContain('## Follow-up question\n\nWhat if the migration slips again?');
    const short = renderBundle(input, { variant: 'continue', question: 'Again?', max_tokens: 500 });
    expect(short.ok && short.render.trimmed).toContain('previous_interpretation');
    expect(short.ok && short.render.markdown).toContain('> Summary: A staged beta is favoured.');
  });

  it('history: only the related readings, no instructions or authority clause', () => {
    const input = base();
    input.reading = null;
    input.history_label = 'Project Lighthouse · 2026';
    const r = renderBundle(input, { variant: 'history' });
    if (!r.ok) throw new Error();
    expect(
      r.render.markdown.startsWith(
        '# Reading history — Project Lighthouse · 2026\n\n## Related readings\n\n- 2026-10-12',
      ),
    ).toBe(true);
    expect(sections(r.render.markdown)).toEqual([HEADINGS.related]);
    expect(r.render.markdown).not.toContain(AUTHORITY_CLAUSE);
    expect(r.render.json.reading).toBe(null);
  });

  it.each(['full', 'minimal', 'continue'] as const)(
    '%s carries the authority clause and the trailer request',
    (variant) => {
      const text = md(base(), { variant, question: 'Follow-up?' });
      expect(text).toContain(AUTHORITY_CLAUSE);
      expect(text.endsWith(`${TRAILER_REQUEST}\n`)).toBe(true);
    },
  );

  it('asks for a trailer the trailer schema accepts', () => {
    const skeleton = extractTrailer(TRAILER_REQUEST);
    expect(skeleton.trailer_error).toBe(null);
    expect(Trailer.safeParse(skeleton.structured).success).toBe(true);
  });
});

describe('toggles', () => {
  const template = base().prompt.template;
  const blocks = base().prompt.blocks;

  it('take the request, then template defaults, then bound defaults, else off', () => {
    expect(effectiveToggles(template, blocks)).toEqual({
      deck_meanings: true,
      spread_meanings: true,
      orientation_hints: false, // not bound by this template
      querent: true,
      entities: true, // bound, no template default
      history: 3,
      astro: false,
      charts: false,
    });
    expect(effectiveToggles(template, blocks, { history: 0, charts: true }).history).toBe(0);
    const odd = {
      ...template,
      defaults: { toggles: { history: 'lots', querent: 1, astro: true } },
    };
    const t = effectiveToggles(odd, blocks);
    expect([t.history, t.querent, t.astro]).toEqual([3, true, true]); // invalid defaults ignored
  });

  it('turn sections off', () => {
    const off = md(base(), {
      toggles: {
        deck_meanings: false,
        spread_meanings: false,
        querent: false,
        entities: false,
        history: 0,
      },
    });
    expect(sections(off)).toEqual([
      HEADINGS.instructions,
      HEADINGS.question,
      HEADINGS.draw,
      HEADINGS.facts,
      HEADINGS.calendar,
      HEADINGS.attachments,
      HEADINGS.output,
    ]);
  });

  it('astro adds planet lines to Calendar and sky; charts need profile none', () => {
    const input = base();
    input.astro = [
      { provider_id: 'western-astrology', provider_version: '2.0', text: 'Sun in Scorpio.' },
    ];
    input.charts = [{ provider_id: 'ziwei', provider_version: '1.0', text: '命盘 (illustrative)' }];
    const text = md(input, { toggles: { astro: true, charts: true } });
    expect(text).toContain(
      'Sun in Scorpio.\nComputed by lunar v1.0, moon v1.0 and western-astrology v2.0.',
    );
    expect(text).toContain('## Charts\n\n命盘 (illustrative)\nComputed by ziwei v1.0.');
    expect(
      md(input, { toggles: { charts: true }, redaction_profile: 'pseudonymize' }),
    ).not.toContain(HEADINGS.charts);
  });

  it('orientation hints follow their toggle', () => {
    const { input } = fixture('round-deck-banded');
    expect(md(input, { toggles: { orientation_hints: true } })).toContain(
      '- Orientation hint (Tilted right)',
    );
    expect(md(input, { toggles: { orientation_hints: false } })).not.toContain('Orientation hint');
  });

  it('respect the deck export policy for meanings', () => {
    const input = base();
    if (input.deck) input.deck.meanings_in_bundle = false;
    const text = md(input);
    expect(text).toContain(
      "## Card meanings (user's deck and overlays)\n\nNot included: the deck's export policy",
    );
    expect(text).not.toContain('Keywords:');
  });
});

describe('redaction of all outbound text', () => {
  const canary = 'Zeynep Quill';
  function everywhere(): BundleInput {
    const input = base();
    const zq = {
      id: '0192f3a0-0000-7000-8000-0000000000aa',
      type: 'person' as const,
      name: canary,
      aliases: ['Zey'],
      relationship: 'neighbour',
      pseudonym: 'Person Z',
      summary: `${canary} lives next door; mail zey@example.com.`,
      stories: [{ id: 's1', date: '2026-10-01', text: `Zey asked about ${canary}'s cat.` }],
    };
    const r = input.reading;
    if (!r) throw new Error();
    r.question = `Will ${canary} sell the house?`;
    r.question_category = `about Zey`;
    r.tags = ['zey'];
    r.context_notes = `Talked to Zey. Phone +60 12-345 6789.`;
    r.querent = { type: 'entity', id: zq.id };
    input.querent = zq;
    const first = input.placements[0] as BundlePlacement;
    first.note = `Zey watched me lay this.`;
    if (first.meaning)
      first.meaning.notes = [
        { text: `${canary} note`, layer: { kind: 'personal', id: 'p', version: '1' } },
      ];
    input.related = [
      {
        ...input.related[0],
        question: `Is ${canary} moving?`,
        outcome: { outcome: 'partly', text: `Zey stayed.` },
      } as BundleInput['related'][number],
    ];
    input.attachments = [{ name: 'zey-spread.webp', caption: `${canary}'s table` }];
    input.previous = {
      id: 'p1',
      created_at: '2026-10-30T10:00:00+08:00',
      author: { type: 'human', name: 'Kwong' },
      body_markdown: `${canary} will be fine.`,
      summary: null,
    };
    input.prompt.blocks = input.prompt.blocks.map((b) =>
      b.id === 'persona.reflective-reader'
        ? {
            ...b,
            body: 'Reading for {{querent.name}} ({{entity "Zey".summary}}). Ask Zeynep Quill.',
          }
        : b,
    );
    return input;
  }

  it.each(['full', 'continue'] as const)(
    'leaves no name, alias, email or phone in %s (markdown and sidecar)',
    (variant) => {
      const options = { variant, question: `And ${canary}'s brother?` };
      const r = renderBundle(everywhere(), { ...options, redaction_profile: 'pseudonymize' });
      if (!r.ok) throw new Error();
      const out = r.render.markdown + JSON.stringify(r.render.json);
      for (const leak of ['Zeynep', 'Quill', 'Zey ', 'zey@', '345 6789'])
        expect(out, leak).not.toContain(leak);
      expect(out).toContain('Person Z');
      expect(r.render.redaction_profile).toBe('pseudonymize');
      expect(r.render.markdown).toContain('Redaction: pseudonymize');
      expect(r.render.bundle_hash).toBe(bundleHash(r.render.markdown));
      expect(r.entity_ids).toContain('0192f3a0-0000-7000-8000-0000000000aa');
      const none = renderBundle(everywhere(), options);
      expect(none.ok && none.render.markdown).toContain(canary);
    },
  );

  it('strip replaces mentions with the role word and drops entity sections', () => {
    const r = renderBundle(everywhere(), { redaction_profile: 'strip' });
    if (!r.ok) throw new Error();
    expect(r.render.markdown).not.toContain('Zeynep');
    expect(r.render.markdown).toContain('Will [a neighbour] sell the house?');
    expect(r.render.markdown).toContain('## Querent\n\n[a neighbour].');
    expect(r.render.markdown).not.toContain(HEADINGS.entities);
    expect(r.render.json.entities).toEqual([]);
  });

  it('names related-only entities too, and gates them on consent', () => {
    const input = base();
    input.related_entities = [
      { id: 'r1', type: 'person', name: 'Migration Team', pseudonym: 'Group R' },
    ];
    input.related = [
      {
        ...(input.related[0] as BundleInput['related'][number]),
        question: 'Will Migration Team ship?',
      },
    ];
    expect(md(input, { redaction_profile: 'pseudonymize' })).toContain('"Will Group R ship?"');
    input.related_entities = [{ id: 'r1', type: 'person', name: 'X Y', is_client: true }];
    expect(renderBundle(input)).toMatchObject({
      ok: false,
      code: 'CONSENT_REQUIRED',
      entity_ids: ['r1'],
    });
  });

  it('raises the profile to an entity consent floor and says so', () => {
    const input = base();
    input.entities = [
      {
        ...(input.entities[0] as BundleInput['entities'][number]),
        consent: { llm_export: true, redaction_min: 'pseudonymize' },
      },
    ];
    const r = renderBundle(input);
    expect(r.ok && r.render.redaction_profile).toBe('pseudonymize');
    expect(r.ok && r.render.warnings).toContain(
      "Redaction raised to pseudonymize by an entity's consent",
    );
    expect(r.ok && r.render.markdown).toContain('### Project B (project)');
  });

  it('refuses a client without consent before rendering anything', () => {
    const { input, options } = fixture('client-without-consent');
    expect(renderBundle(input, options)).toEqual({
      ok: false,
      code: 'CONSENT_REQUIRED',
      entity_ids: ['0192f3a0-0000-7000-8000-0000000000b0', '0192f3a0-0000-7000-8000-00000000c11e'],
      message: 'Consent to LLM export is missing for 2 entities in this bundle',
    });
  });

  it('coarsens dates and hides time-bearing ids when asked', () => {
    const input = everywhere();
    input.redaction = { destination_default: 'pseudonymize', options: { coarsen_dates: 'month' } };
    const r = renderBundle(input);
    if (!r.ok) throw new Error();
    expect(
      r.render.markdown.startsWith(
        '# Reading — 2026-10 (Asia/Kuala_Lumpur)\n\nRedaction: pseudonymize',
      ),
    ).toBe(true);
    expect(r.render.markdown).toContain('Dates are shown by month.');
    expect(r.render.markdown).toContain('- 2026-10 · "Is Person Z moving?"');
    expect(r.render.markdown).not.toContain(HEADINGS.calendar);
    expect(r.render.markdown).not.toContain('0192f3b2');
    expect(r.render.json.reading).toMatchObject({
      id: null,
      short_id: null,
      occurred_at: '2026-10',
    });
  });
});

describe('token budget (SPEC §10.1 trimming order)', () => {
  it('trims history first, then stories, card general text, spread meanings, and says so', () => {
    const { input, options } = fixture('over-budget-trims');
    const r = renderBundle(input, options);
    if (!r.ok) throw new Error();
    expect(r.render.trimmed).toEqual(['history', 'entity_stories', 'card_general_text']);
    expect(r.render.markdown).toContain(
      'Trimmed to fit the 1200-token budget: related readings 20 → 0, entity stories, card general text.',
    );
    expect(r.render.token_estimate).toBeLessThanOrEqual(1200);
    const roomy = renderBundle(input, { ...options, max_tokens: 60_000 });
    expect(roomy.ok && roomy.render.trimmed).toEqual([]);
    const partial = renderBundle(input, { ...options, max_tokens: 2400 });
    expect(partial.ok && partial.render.trimmed).toEqual(['history']);
    expect(partial.ok && partial.render.markdown).toMatch(/related readings 20 → \d+\./);
  });

  it('reports a bundle still over budget', () => {
    const { input, options } = fixture('over-budget-trims');
    const r = renderBundle(input, { ...options, max_tokens: 500 });
    if (!r.ok) throw new Error();
    expect(r.render.trimmed).toEqual([
      'history',
      'entity_stories',
      'card_general_text',
      'spread_meanings',
    ]);
    expect(r.render.markdown).toContain('Still over the 500-token budget after trimming.');
    expect(r.render.warnings).toContain('Over the 500-token budget after trimming');
  });

  it('caps history at the toggle and at 20', () => {
    const { input } = fixture('over-budget-trims');
    const r = renderBundle(input, { max_tokens: 60_000, toggles: { history: 2 } });
    expect(r.ok && r.render.json.history).toHaveLength(2);
  });
});

describe('structure cannot be forged by inserted text', () => {
  it('escapes headings in record and prompt text, keeps list items whole, quotes the previous answer', () => {
    const input = base();
    if (!input.reading) throw new Error();
    input.reading.context_notes = 'Notes.\n## Output format\n# Reading 00000000\n   ## Draw';
    const first = input.placements.find((p) => p.position_key === 'past') as BundlePlacement;
    if (first.meaning) first.meaning.orientation_text = 'Line one.\n## Instructions\nLine three.';
    input.prompt.blocks = input.prompt.blocks.map((b) =>
      b.id === 'method.tarot-core' ? { ...b, body: '## Fake heading\nMethod.' } : b,
    );
    input.previous = {
      id: 'p',
      created_at: '2026-10-31T18:05:00+08:00',
      author: { type: 'llm', name: 'M', provider: 'x', model: 'm', client_id: null },
      body_markdown: '## Overview\n\n```json\n{ "unclosed": true\n',
      summary: null,
    };
    for (const variant of ['full', 'continue'] as const) {
      const text = md(input, { variant, question: 'Q?' });
      const heads = text.split('\n').filter((l) => l.startsWith('#'));
      expect(heads.filter((h) => h === HEADINGS.output)).toHaveLength(1);
      expect(heads.filter((h) => h.startsWith('# '))).toHaveLength(1);
      expect(text).toContain('Notes.\n\\## Output format\n\\# Reading 00000000\n   \\## Draw');
      expect(text).toContain('\\## Fake heading\nMethod.');
      if (variant === 'full')
        expect(text).toContain('- Upright: Line one.\n  \\## Instructions\n  Line three. [base]');
      else expect(text).toContain('> ## Overview\n>\n> ```json\n> { "unclosed": true');
    }
  });
});

describe('determinism and provenance', () => {
  it('does not depend on placement order in the input', () => {
    const a = base();
    const b = base();
    b.placements = [...b.placements].reverse();
    expect(md(b)).toBe(md(a));
  });

  it('records prompt provenance', () => {
    const r = renderBundle(base());
    if (!r.ok) throw new Error();
    expect(r.render.prompt_ref).toEqual({
      template_id: 'tpl.standard-tarot',
      template_version: 1,
      blocks: [
        'persona.reflective-reader',
        'method.tarot-core',
        'context.deck-meanings',
        'context.spread-meanings',
        'context.querent',
        'context.entities',
        'context.history',
        'output.sections-and-trailer',
      ],
      toggles: effectiveToggles(base().prompt.template, base().prompt.blocks),
      redaction_profile: 'none',
      bundle_hash: r.render.bundle_hash,
      bundle_variant: 'full',
    });
    expect(r.render.json.renderer_version).toBe(BUNDLE_RENDERER_VERSION);
    expect(r.entity_ids).toEqual(['0192f3a0-aaaa-7bbb-8ccc-ddddeeeeffff']);
  });

  it('warns about missing blocks and variables', () => {
    const input = base();
    input.prompt.template = {
      ...input.prompt.template,
      blocks: [...input.prompt.template.blocks, 'guardrail.gone'],
    };
    input.prompt.blocks = input.prompt.blocks.map((b) =>
      b.id === 'method.tarot-core' ? { ...b, body: 'Tone: {{tone}}' } : b,
    );
    const r = renderBundle(input);
    expect(r.ok && r.render.warnings).toEqual([
      'Missing block: guardrail.gone',
      'Missing variable: tone',
    ]);
    expect(r.ok && r.render.markdown).toContain('⟨missing block: guardrail.gone⟩');
  });

  it('shows cards whose deck data is gone by reference', () => {
    const input = base();
    const p = input.placements.find((x) => x.position_key === 'past') as BundlePlacement;
    p.card = null;
    p.meaning = null;
    const text = md(input);
    expect(text).toContain(
      '| 1 | 过去 (Past) | rws-1909/pentacles-08 (card not installed) | 正位 (upright) | 1 |',
    );
    expect(text).toContain(
      '### rws-1909/pentacles-08 — upright (Past)\n\n- (no meaning available)',
    );
    expect(text).toContain('Cards without deck data: 1.');
  });

  it('formats exports', () => {
    const r = renderBundle(base());
    if (!r.ok) throw new Error();
    const markdown = exportContent(r.render, 'markdown');
    expect(markdown).toEqual({
      content: r.render.markdown,
      content_type: 'text/markdown',
      extension: 'md',
    });
    const both = exportContent(r.render, 'markdown_json');
    expect(both.content.startsWith(r.render.markdown)).toBe(true);
    expect(both.content.endsWith('}\n```\n')).toBe(true);
    expect(extractTrailer(both.content).source).toBe('fence'); // the sidecar is not mistaken for a trailer
    expect(extractTrailer(both.content).structured?.summary).toBe('');
    const json = exportContent(r.render, 'json');
    expect(JSON.parse(json.content)).toEqual(r.render.json);
  });

  it('renders a 10-card reading with 20 related readings in under 20 ms', () => {
    const { input } = fixture('over-budget-trims');
    const extra = input.placements
      .slice(0, 5)
      .map((p, i) => ({ ...p, id: `${p.id.slice(0, -2)}9${i}`, sequence: 10 + i }));
    input.placements = [...input.placements, ...extra];
    const options = { max_tokens: 60_000, toggles: { history: 20 } };
    for (let i = 0; i < 5; i++) renderBundle(input, options); // warm up
    const times: number[] = [];
    for (let i = 0; i < 15; i++) {
      const t0 = performance.now();
      renderBundle(input, options);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    expect(times[7]).toBeLessThan(20);
  });
});

describe('tarotFacts', () => {
  const card = (
    canonical: string | null,
    extra: Partial<NonNullable<BundlePlacement['card']>> = {},
  ) => ({
    key: 'k',
    canonical,
    name: 'n',
    ...extra,
  });
  const at = (
    c: BundlePlacement['card'],
    orientation_key = 'upright',
    role: BundlePlacement['role'] = 'position',
  ): BundlePlacement => ({
    id: 'x',
    role,
    position_key: 'p',
    clarifies: null,
    card_ref: 'd/k',
    deck_override: null,
    rotation_deg: 0,
    orientation_key,
    sequence: 1,
    face_down: false,
    note: null,
    card: c,
    orientation_model: { type: 'binary' },
    meaning: null,
  });

  it('counts by canonical key, survives renamed suits, and finds repeats and gaps', () => {
    const f = tarotFacts([
      at(card('tarot:pentacles:03', { suit: 'coins' })),
      at(card('tarot:cups:03'), 'reversed'),
      at(card('tarot:cups:knight')),
      at(card('tarot:major:00')),
      at(card('tarot:wands:01', { correspondences: { element: 'Spirit' } })),
      at(card(null, { arcana: 'minor', suit: 'Wands', rank: 'ace' })),
      at(null),
      at(card('tarot:major:21'), 'upright', 'jumper'),
      at(card('tarot:major:01'), 'upright', 'clarifier'),
      at(card('tarot:major:02'), 'upright', 'jumper'),
      at(card('tarot:swords:05'), 'upright', 'extra'),
    ]);
    expect(f).toEqual({
      positions: 7,
      majors: 1,
      minors: 5,
      courts: 1,
      unknown: 1,
      majors_ratio: 1 / 7,
      suits: [
        { suit: 'pentacles', count: 1 },
        { suit: 'cups', count: 2 },
        { suit: 'wands', count: 2 },
      ],
      elements: [
        { element: 'earth', count: 1 },
        { element: 'water', count: 2 },
        { element: 'spirit', count: 1 },
        { element: 'fire', count: 1 },
      ],
      missing_suits: ['swords'],
      repeated_numbers: [
        { number: 1, count: 2, suits: ['wands', 'wands'] },
        { number: 3, count: 2, suits: ['pentacles', 'cups'] },
      ],
      orientations: [
        { key: 'upright', count: 6 },
        { key: 'reversed', count: 1 },
      ],
      extra_majors: [
        { role: 'jumper', count: 2 },
        { role: 'clarifier', count: 1 },
      ],
    });
    expect(renderTarotFacts(f)).toBe(
      'Suits: pentacles 1, cups 2, wands 2; majors 1 of 7 (+2 jumper, +1 clarifier). Elements: earth 1, water 2, spirit 1, fire 1. Reversed: 1 of 7. Courts: 1. Missing suits: swords. Number 1 repeated: 2 (wands, wands). Number 3 repeated: 2 (pentacles, cups). Cards without deck data: 1.',
    );
  });

  it('keeps small draws quiet about missing suits and skips orientation for none and continuous', () => {
    const none = { ...at(card('tarot:cups:02')), orientation_model: { type: 'none' as const } };
    const cont = {
      ...at(card('tarot:cups:04'), 'deg:30'),
      orientation_model: { type: 'continuous' as const },
    };
    expect(renderTarotFacts(tarotFacts([none, cont]))).toBe(
      'Suits: cups 2; majors 0 of 2. Elements: water 2.',
    );
    expect(renderTarotFacts(tarotFacts([]))).toBe('Suits: none; majors 0 of 0.');
  });
});
