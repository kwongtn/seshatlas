// Data for a screen: loading, data, error and retry as runes. Create it while a component initialises;
// reactive values read synchronously inside `load` (route params, filters) re-run it when they change,
// and the previous request is aborted.
import { untrack } from 'svelte';

export interface Resource<T> {
  readonly data: T | undefined;
  readonly error: unknown;
  /** True until the first result, and again while a retry or reload runs. */
  readonly loading: boolean;
  retry(): void;
  /** Replace the data locally (after a write that returned the new value). */
  set(value: T): void;
}

export function resource<T>(load: (signal: AbortSignal) => Promise<T>): Resource<T> {
  let data = $state.raw<T | undefined>(undefined);
  let error = $state.raw<unknown>(undefined);
  let loading = $state(true);
  let generation = $state(0);

  $effect(() => {
    generation; // retry() bumps this to re-run
    const ctrl = new AbortController();
    loading = true;
    error = undefined;
    load(ctrl.signal).then(
      (value) => {
        if (ctrl.signal.aborted) return;
        data = value;
        loading = false;
      },
      (e: unknown) => {
        if (ctrl.signal.aborted) return;
        error = e;
        loading = false;
      },
    );
    return () => ctrl.abort();
  });

  return {
    get data() {
      return data;
    },
    get error() {
      return error;
    },
    get loading() {
      return loading;
    },
    retry() {
      untrack(() => generation++);
    },
    set(value: T) {
      data = value;
    },
  };
}
