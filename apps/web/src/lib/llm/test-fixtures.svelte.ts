// Test data for the LLM-loop screens (tests only): records that pass the real response schemas, and a
// stand-in for `$app/state` / `$app/navigation` whose URL and params a test sets.
import type {
  BundleRender,
  ExportRecord,
  FollowUp,
  InterpretationView,
  OpenLoopItem,
  Prediction,
  PromptCatalog,
} from '@seshatlas/core';
import { vi } from 'vitest';
import { ids } from '../../test/fixtures.js';

export const AT = '2026-10-31T17:48:00+08:00';
export const HASH = `sha256:${'a'.repeat(64)}`;
/** A valid UUIDv7-shaped id; `kind` is one hex digit to tell record types apart. */
export const uid = (kind: string, n: number) =>
  `0192f3b2-7c1e-7${kind}00-8000-${String(n).padStart(12, '0')}`;

const promptRef = {
  template_id: 'tpl.standard-tarot',
  template_version: 1,
  blocks: ['persona.reflective-reader'],
  toggles: {},
  redaction_profile: 'none' as const,
  bundle_hash: HASH,
  bundle_variant: 'full' as const,
};

export function interpretation(overrides: Partial<InterpretationView> = {}): InterpretationView {
  return {
    id: ids.interpretation,
    reading_id: ids.reading,
    reading_revision: 1,
    author: {
      type: 'llm',
      name: 'Claude',
      provider: 'anthropic',
      model: 'claude-fable-5-1',
      client_id: null,
    },
    channel: 'paste',
    status: 'accepted',
    status_changed_at: AT,
    body_markdown: 'The **Moon** asks for patience.',
    structured: null,
    trailer_error: null,
    prompt_ref: promptRef,
    language: 'en',
    rating: null,
    created_at: AT,
    updated_at: AT,
    deleted_at: null,
    invented_cards: [],
    ...overrides,
  };
}

export function prediction(overrides: Partial<Prediction> = {}): Prediction {
  return {
    id: ids.prediction,
    interpretation_id: ids.interpretation,
    reading_id: ids.reading,
    text: 'The beta ships within three weeks.',
    horizon: { kind: 'relative', from: '2026-11-07', to: '2026-11-21', relative: '1-3 weeks' },
    confidence: null,
    check_in_at: '2026-11-21T17:48:00+08:00',
    status: 'open',
    created_at: AT,
    updated_at: AT,
    deleted_at: null,
    ...overrides,
  };
}

export function followUp(overrides: Partial<FollowUp> = {}): FollowUp {
  return {
    id: uid('f', 1),
    reading_id: ids.reading,
    prediction_id: ids.prediction,
    recorded_at: AT,
    outcome: 'happened',
    text: '',
    rating: null,
    created_at: AT,
    updated_at: AT,
    deleted_at: null,
    ...overrides,
  };
}

export function exportRecord(overrides: Partial<ExportRecord> = {}): ExportRecord {
  return {
    id: ids.exportRecord,
    reading_id: ids.reading,
    reading_revision: 1,
    entity_ids: [],
    variant: 'full',
    redaction_profile: 'none',
    destination: 'clipboard',
    bundle_hash: HASH,
    bytes: 1200,
    prompt_ref: promptRef,
    created_at: AT,
    ...overrides,
  };
}

export function bundleRender(
  markdown = '# Reading 0192f3b2\n\n## Question\n\nBeta?',
  overrides: Partial<BundleRender> = {},
): BundleRender {
  return {
    markdown,
    json: {
      schema: 'seshatlas/bundle/v1',
      renderer_version: '1.0.0',
      variant: 'full',
      reading: null,
      deck: null,
      spread: null,
      placements: [],
      meanings: {},
      facts: null,
      querent: null,
      entities: [],
      history: [],
      calendar: {},
      charts: {},
      attachments: [],
      previous: null,
      followup_question: null,
      instructions: [],
      template: { id: 'tpl.standard-tarot', version: 1 },
      toggles: {},
      redaction_profile: 'none',
      token_estimate: 120,
      token_budget: 8000,
      trimmed: [],
      warnings: [],
      bundle_hash: HASH,
    },
    bundle_hash: HASH,
    token_estimate: 120,
    token_budget: 8000,
    trimmed: [],
    warnings: [],
    redaction_profile: 'none',
    prompt_ref: promptRef,
    variables: [],
    ...overrides,
  };
}

export function promptCatalog(): PromptCatalog {
  const base = {
    blocks: ['persona.reflective-reader'],
    order_mode: 'category' as const,
    default_variant: 'full' as const,
    variables: {},
    pack_ref: 'default-prompts@1.0.0',
  };
  const block = (
    id: string,
    title: string,
    body: string | null,
    extra: Record<string, unknown> = {},
  ) => ({
    id,
    category: id.slice(0, id.indexOf('.')) as 'persona',
    title,
    body,
    toggle: null,
    methods: [],
    pack_ref: 'default-prompts@1.0.0',
    ...extra,
  });
  return {
    blocks: [
      block(
        'persona.reflective-reader',
        'Reflective tarot reader',
        'You are a reflective reader for {{querent.name}}.',
      ),
      block(
        'persona.traditional-reader',
        'Traditional tarot reader',
        'You are a traditional reader.',
      ),
      block('method.tarot-core', 'Tarot: read by position', 'Read by position.', {
        methods: ['tarot'],
      }),
      block('method.lenormand-core', 'Lenormand: read by combination', 'Read by combination.', {
        methods: ['lenormand'],
      }),
      block('context.querent', 'Include the querent’s profile', null, { toggle: 'querent' }),
      block('output.concise-and-trailer', 'Concise answer with JSON trailer', 'Answer briefly.'),
      block('guardrail.no-fatalism', 'No fatalism', 'Avoid fatalism.'),
    ],
    templates: [
      {
        ...base,
        id: 'tpl.standard-tarot',
        blocks: [
          'persona.reflective-reader',
          'method.tarot-core',
          'context.querent',
          'output.concise-and-trailer',
          'guardrail.no-fatalism',
        ],
        version: 1,
        name: 'Standard tarot reading',
        description: 'Full context.',
        default_toggles: {
          deck_meanings: true,
          spread_meanings: true,
          orientation_hints: true,
          querent: true,
          entities: true,
          history: 3,
          astro: false,
          charts: false,
        },
      },
      {
        ...base,
        id: 'tpl.concise-tarot',
        blocks: ['persona.reflective-reader', 'output.concise-and-trailer'],
        version: 1,
        name: 'Concise tarot reading',
        description: 'Short.',
        default_toggles: {
          deck_meanings: true,
          spread_meanings: true,
          entities: false,
          history: 0,
        },
      },
    ],
  };
}

export function openLoop(
  n: number,
  checkInAt: string,
  overrides: Partial<OpenLoopItem> = {},
): OpenLoopItem {
  return {
    prediction: prediction({ id: uid('d', n), text: `Prediction ${n}`, check_in_at: checkInAt }),
    reading: {
      id: ids.reading,
      kind: 'reading',
      occurred_at: AT,
      tz: 'Asia/Kuala_Lumpur',
      question: `Question ${n}`,
    },
    author: {
      type: 'llm',
      name: 'Claude',
      provider: 'anthropic',
      model: 'claude-fable-5-1',
      client_id: null,
    },
    ...overrides,
  };
}

/** jsdom has no modal dialogs; enough of one for `Dialog.svelte` (open, close, the close event). */
export function polyfillDialog() {
  const proto = HTMLDialogElement.prototype;
  if (typeof proto.showModal === 'function') return;
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  proto.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

/** A clipboard that records what was written (or fails, for the fallback path). */
export function stubClipboard(fail = false) {
  const writeText = vi.fn(async (_text: string) => {
    if (fail) throw new DOMException('Denied', 'NotAllowedError');
  });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  return writeText;
}

// `$app/state` and `$app/navigation` for screens under test: vi.mock('$app/state', () => import(...)).
const nav = $state({ url: new URL('http://localhost/'), params: {} as Record<string, string> });
export const page = {
  get url() {
    return nav.url;
  },
  get params() {
    return nav.params;
  },
};
export const goto = vi.fn(async (href: string | URL) => {
  nav.url = new URL(href, nav.url);
});
export function setPage(href: string, params: Record<string, string> = {}) {
  nav.url = new URL(href, 'http://localhost');
  nav.params = params;
  goto.mockClear();
}
