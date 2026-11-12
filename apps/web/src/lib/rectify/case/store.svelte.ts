// The state of one open case (MRE.3 U0a): the server's copy, the person's edits that are not on the server yet, and the
// autosave between them.
//  - An edit shows at once (`answerOf`, `view`) and is sent after a short pause. Saves reach the server one at a time, in order:
//    an edit made while a save is in flight waits for it, and the last value of a key wins (contracts 6.1, no If-Match).
//  - A save that fails keeps the draft, so what the person typed stays on screen. The next edit or `flush()` sends it again.
//  - `flush()` resolves when nothing is waiting. The run store awaits it before it reads `case`, so a derive never runs on a stale copy.
//  - `leave()` flushes and writes one `leave` revision, only if something was saved in this visit (contracts 6.1).
//  - Life events (MRE.6 B2): once the pack is known (`setPack`, the run store passes it) and the server's copy holds a dated event while
//    the soft switch is untouched, the store saves the switch on with the pack's techniques. Only the untouched switch: see `autoSoft`.
import type {
  AnswerEntry,
  AnswerInput,
  CaseSettings,
  CaseView,
  PatchCase,
  QuestionPack,
} from '@seshatlas/core';
import { getContext, setContext } from 'svelte';
import { call } from '../../api/client.svelte.js';
import { autoSoft } from './events.js';

/** The four calls the store makes. The app uses `apiCaseClient`; tests pass a fake. */
export interface CaseClient {
  get(id: string): Promise<CaseView>;
  patch(id: string, body: PatchCase): Promise<CaseView>;
  undo(id: string, key: string): Promise<CaseView>;
  saveVersion(id: string, reason: 'leave' | 'manual'): Promise<void>;
}

export const apiCaseClient: CaseClient = {
  get: (id) => call('GET /api/rectify/cases/:id', { params: { id } }),
  patch: (id, body) => call('PATCH /api/rectify/cases/:id', { params: { id }, body }),
  // The key may hold a `#` (`events#1`); the client encodes the path segment.
  undo: (id, key) => call('POST /api/rectify/cases/:id/answers/:key/undo', { params: { id, key } }),
  saveVersion: async (id, reason) => {
    await call('POST /api/rectify/cases/:id/revisions', { params: { id }, body: { reason } });
  },
};

/** `dirty` = an edit waits for its turn; `saving` = a request is out. The shared `SavedStatus` shows both as "Saving". */
export type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'failed';

/** `PatchCase` with the settings as the store holds them (complete), so the overlay in `view` needs no cast. */
export type CaseEdit = Omit<PatchCase, 'settings'> & { settings?: CaseSettings };

/** Later wins per answer key and per field; `settings` replaces whole (the server does the same). */
function merge(base: CaseEdit | null, next: CaseEdit): CaseEdit {
  const answers = base?.answers || next.answers ? { ...base?.answers, ...next.answers } : undefined;
  return { ...base, ...next, ...(answers ? { answers } : {}) };
}

function inputOf(entry: AnswerEntry): AnswerInput {
  const { answered_at: _at, history: _history, ...input } = entry;
  return input;
}

export class CaseStore {
  readonly id: string;
  #client: CaseClient;
  #debounceMs: number;
  #server = $state.raw<CaseView | null>(null);
  /** Sent, no response yet. */
  #inflight = $state.raw<CaseEdit | null>(null);
  /** Not sent yet. */
  #draft = $state.raw<CaseEdit | null>(null);
  #phase = $state.raw<'idle' | 'saved' | 'failed'>('idle');
  #error = $state.raw<unknown>(null);
  #loading = $state(true);
  #loadError = $state.raw<unknown>(null);
  #pack = $state.raw<QuestionPack | null>(null);
  #timer: ReturnType<typeof setTimeout> | undefined;
  #running: Promise<void> | null = null;
  /** Something reached the server in this visit, so leaving is worth a revision. */
  #saved = false;

  constructor(client: CaseClient, id: string, options: { debounceMs?: number } = {}) {
    this.#client = client;
    this.id = id;
    this.#debounceMs = options.debounceMs ?? 600;
  }

  async load(): Promise<void> {
    this.#loading = true;
    this.#loadError = null;
    try {
      this.#adopt(await this.#client.get(this.id));
    } catch (e) {
      this.#loadError = e;
    } finally {
      this.#loading = false;
    }
  }

  get loading(): boolean {
    return this.#loading;
  }
  get loadError(): unknown {
    return this.#loadError;
  }
  /** The pack of the case, once a screen that loaded it has said so (`setPack`). */
  get pack(): QuestionPack | null {
    return this.#pack;
  }
  /** Tells the store which pack the case reads, so it can tell a life event from any other answer. */
  setPack(pack: QuestionPack | null): void {
    this.#pack = pack;
    this.#autoSoft();
  }
  /** The server's copy, as of the last response. Answers carry their history. Unsent edits are not in it. */
  get case(): CaseView | null {
    return this.#server;
  }
  /** The case with the unsent edits laid over every field except `answers` (use `answerOf` for those). */
  get view(): CaseView | null {
    const s = this.#server;
    if (!s) return null;
    const p = merge(this.#inflight, this.#draft ?? {});
    return {
      ...s,
      title: p.title ?? s.title,
      notes: p.notes ?? s.notes,
      status: p.status ?? s.status,
      settings: p.settings ?? s.settings,
      entity_id: p.entity_id !== undefined ? p.entity_id : s.entity_id,
      selection: p.selection !== undefined ? p.selection : s.selection,
    };
  }
  get settings(): CaseSettings | null {
    return this.view?.settings ?? null;
  }
  get status(): SaveStatus {
    if (this.#inflight) return 'saving';
    if (this.#draft) return this.#phase === 'failed' ? 'failed' : 'dirty';
    return this.#phase;
  }
  get error(): unknown {
    return this.#error;
  }
  /** Edits that are not on the server (the layout can warn before leaving). */
  get unsaved(): boolean {
    return this.#inflight !== null || this.#draft !== null;
  }

  /** The answer as the person sees it: their unsent edit, else the server's. */
  answerOf(key: string): AnswerInput | undefined {
    const pending = this.#draft?.answers?.[key] ?? this.#inflight?.answers?.[key];
    if (pending) return pending;
    const entry = this.#server?.answers[key];
    return entry ? inputOf(entry) : undefined;
  }
  isIgnored(key: string): boolean {
    return this.settings?.ignored_answers.includes(key) ?? false;
  }

  /** Any field of `PatchCase`; the rest are shortcuts. Does nothing before the case is loaded. */
  edit(change: CaseEdit): void {
    if (!this.#server) return;
    this.#draft = merge(this.#draft, change);
    if (this.#phase === 'failed') this.#phase = 'idle'; // we are about to try again
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.#pump(), this.#debounceMs);
  }
  setAnswer(key: string, input: AnswerInput): void {
    this.edit({ answers: { [key]: input } });
  }
  patchSettings(change: Partial<CaseSettings>): void {
    const settings = this.settings;
    if (settings) this.edit({ settings: { ...settings, ...change } });
  }
  setIgnored(key: string, ignored: boolean): void {
    const list = this.settings?.ignored_answers;
    if (!list || list.includes(key) === ignored) return;
    this.patchSettings({
      ignored_answers: ignored ? [...list, key] : list.filter((k) => k !== key),
    });
  }

  /** Sends what waits, now. True when nothing is left unsaved. */
  async flush(): Promise<boolean> {
    clearTimeout(this.#timer);
    await this.#pump();
    // A failed undo leaves no draft to retry: "Try again" just clears the message.
    if (!this.#draft && this.#phase === 'failed') this.#phase = 'idle';
    return !this.unsaved;
  }

  /** Restores the previous state of one answer (the server keeps five). Saves pending edits first, so the order holds. */
  async undo(key: string): Promise<boolean> {
    if (!(await this.flush())) return false;
    try {
      this.#adopt(await this.#client.undo(this.id, key));
      this.#phase = 'saved';
      this.#saved = true;
      return true;
    } catch (e) {
      this.#error = e;
      this.#phase = 'failed';
      return false;
    }
  }

  /** Call when the person leaves the case: saves what waits, then one `leave` revision if this visit changed anything. */
  async leave(): Promise<void> {
    await this.flush();
    if (!this.#saved) return;
    this.#saved = false;
    // A missed revision loses nothing: the case itself is already saved.
    await this.#client.saveVersion(this.id, 'leave').catch(() => {});
  }

  destroy(): void {
    clearTimeout(this.#timer);
  }

  /** A copy from the server replaces the held one; then the life-event rule looks at it. */
  #adopt(copy: CaseView): void {
    this.#server = copy;
    this.#autoSoft();
  }

  /** First dated event and the switch untouched: save it on (an ordinary edit, so it is sent in order with the rest). */
  #autoSoft(): void {
    const view = this.view;
    const soft = view && this.#server && autoSoft(this.#server.answers, view.settings, this.#pack);
    if (soft) this.patchSettings({ soft });
  }

  /** One request at a time; the loop in `#drain` picks up edits made while a request was out. */
  #pump(): Promise<void> {
    if (this.#running) return this.#running;
    // `finally` runs after this assignment even when `#drain` settles without a single await.
    const run = this.#drain().finally(() => {
      this.#running = null;
    });
    this.#running = run;
    return run;
  }

  async #drain(): Promise<void> {
    while (this.#draft) {
      const body = this.#draft;
      this.#inflight = body;
      this.#draft = null;
      try {
        const copy = await this.#client.patch(this.id, body);
        this.#inflight = null;
        this.#phase = 'saved';
        this.#saved = true;
        this.#adopt(copy);
      } catch (e) {
        // Keep what was typed; an edit made meanwhile is newer and wins per key.
        this.#draft = merge(body, this.#draft ?? {});
        this.#inflight = null;
        this.#error = e;
        this.#phase = 'failed';
        return;
      }
    }
  }
}

const KEY = Symbol('rectify-case-store');
/** The `[id]` layout provides the store; its screens read it. */
export function provideCaseStore(store: CaseStore): CaseStore {
  return setContext(KEY, store);
}
export function useCaseStore(): CaseStore {
  const store = getContext<CaseStore | undefined>(KEY);
  if (!store) throw new Error('useCaseStore: no case store in context');
  return store;
}
