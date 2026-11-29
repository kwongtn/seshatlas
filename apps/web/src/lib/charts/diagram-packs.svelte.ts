// The diagram packs a person can see on the chart page (CP phase 3, ADR-0134 items 5 and 7): the list of installed packs, one pack's
// files and its compiled form, and the kinds the person chose (the settings group `chart_diagrams`). Nothing is asked for until a kind is
// wanted (the person chose one, or a print address names one), so the page of someone who never did makes no request. A pack that is
// gone, that does not compile on this build or that cannot be fetched is a STATE here, never a thrown error: the figure says it calmly
// and the built-in picture stays as it is. Answers land in state after the request, never during a derivation (as `style.svelte.ts`).
// Shortcuts: the list and each pack are read once per page load (an import or a removal in Settings shows after a reload, as the chart
// styles do; a failure stays until then), and a pack is compiled without running it over its own samples and without the outlined
// character set (the server did both at install, and drawing the chart says the rest).
import { type DiagramKindView, type DiagramPackSummary, isAppError } from '@seshatlas/core';
import {
  type DiagramPack,
  diagramFilesFromText,
  type PackKindId,
  parseChartDiagram,
} from '@seshatlas/core/chartviz';
import { call } from '../api/client.svelte.js';
import { settings } from '../settings.svelte.js';

/** The kinds the person chose, in the order they chose them. */
export const chosenKinds = (): readonly PackKindId[] =>
  settings.current?.chart_diagrams?.kinds ?? [];

/** One picture a pack draws: the pack and the kind's own entry (its name, options and details). */
export type PackKind = { summary: DiagramPackSummary; kind: DiagramKindView };

export type PackState =
  | { status: 'loading' }
  | { status: 'ready'; pack: DiagramPack; hash: string }
  /** Not installed or switched off (the server answered 404): the calm "not available any more". */
  | { status: 'gone' }
  /** Read, but this build cannot compile it (a newer grammar, a damaged file). */
  | { status: 'invalid' }
  /** The request failed (offline, a busy server). */
  | { status: 'failed' };

let items = $state.raw<readonly DiagramPackSummary[]>([]);
let listStatus = $state<'loading' | 'ready' | 'failed'>('loading');
let listAsked = false;
// Raw, not a deep proxy: a compiled pack is a large tree that nothing mutates (each answer replaces the record).
let packs = $state.raw<Record<string, PackState>>({});
const packsAsked = new Set<string>();
/** Compiled packs by their checksum: two refs of the same files, or the same pack read twice, compile once. */
const compiled = new Map<string, DiagramPack | null>();

/** The pack's ref as the route takes it. */
export const refOf = (s: Pick<DiagramPackSummary, 'id' | 'version'>): string =>
  `${s.id}@${s.version}`;

function ensureList(): void {
  if (listAsked) return;
  listAsked = true;
  call('GET /api/chart-diagrams').then(
    (r) => {
      items = r.items;
      listStatus = 'ready';
    },
    () => {
      listStatus = 'failed';
    },
  );
}

function ensurePack(summary: DiagramPackSummary): void {
  const ref = refOf(summary);
  if (packsAsked.has(ref)) return;
  packsAsked.add(ref);
  call('GET /api/chart-diagrams/:ref', { params: { ref } }).then(
    (view) => {
      let pack = compiled.get(view.hash);
      if (pack === undefined) {
        const { files, problems } = diagramFilesFromText(view.files);
        pack =
          problems.length === 0
            ? parseChartDiagram(files, {
                packId: view.summary.id,
                samples: false,
                // shortcut: no outline set in the browser (it is large and the screen draws live text); the server judged the attribution
                // against it at install, so a pack it accepted is not refused here for a character the outlines hold.
                outlineMissing: () => [],
              }).pack
            : null;
        compiled.set(view.hash, pack);
      }
      packs = {
        ...packs,
        [ref]: pack ? { status: 'ready', pack, hash: view.hash } : { status: 'invalid' },
      };
    },
    (e: unknown) => {
      packs = {
        ...packs,
        [ref]: { status: isAppError(e) && e.code === 'NOT_FOUND' ? 'gone' : 'failed' },
      };
    },
  );
}

export const diagramPacks = {
  /** Where the list stands; reading it asks for the list (callers read it only when a kind is wanted). */
  get list(): 'loading' | 'ready' | 'failed' {
    ensureList();
    return listStatus;
  },
  /** The pack that draws `kind` and its entry, or undefined while the list loads and for a kind no installed pack draws. */
  kindOf(kind: PackKindId): PackKind | undefined {
    ensureList();
    for (const summary of items) {
      const hit = summary.kinds.find((k) => k.kind === kind);
      if (hit) return { summary, kind: hit };
    }
    return undefined;
  },
  /** The pack's state (it is asked for once). */
  stateOf(summary: DiagramPackSummary): PackState {
    ensurePack(summary);
    return packs[refOf(summary)] ?? { status: 'loading' };
  },
  /** Tests: forget everything that was read. */
  reset(): void {
    items = [];
    listStatus = 'loading';
    listAsked = false;
    packs = {};
    packsAsked.clear();
    compiled.clear();
  },
};
