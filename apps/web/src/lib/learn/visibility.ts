// Page visibility as a small injectable source: the frame loop and the live follow both stop while the tab is hidden.
export interface Visibility {
  readonly hidden: boolean;
  /** Calls `cb` whenever `hidden` changes; the returned function stops listening. */
  subscribe(cb: () => void): () => void;
}

export function documentVisibility(doc: Document | undefined = globalThis.document): Visibility {
  if (!doc) return { hidden: false, subscribe: () => () => {} };
  return {
    get hidden() {
      return doc.hidden;
    },
    subscribe(cb) {
      doc.addEventListener('visibilitychange', cb);
      return () => doc.removeEventListener('visibilitychange', cb);
    },
  };
}

/** A visibility source a test can flip. */
export function manualVisibility(): Visibility & { set(hidden: boolean): void } {
  let hidden = false;
  const listeners = new Set<() => void>();
  return {
    get hidden() {
      return hidden;
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    set(next) {
      if (next === hidden) return;
      hidden = next;
      for (const cb of [...listeners]) cb();
    },
  };
}
