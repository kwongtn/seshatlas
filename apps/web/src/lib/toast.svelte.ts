// Transient messages, including the Undo toast for soft deletes. Timers pause while a toast is
// hovered or focused (WCAG 2.2.1), and an Undo toast stays long enough to reach with a keyboard.
import { t } from './i18n/index.svelte.js';

export type ToastTone = 'info' | 'success' | 'error';

export interface ToastAction {
  label: string;
  run: () => void | Promise<void>;
}

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: ToastAction | undefined;
  /** Milliseconds; 0 keeps it until dismissed. */
  timeout: number;
}

let items = $state<ToastItem[]>([]);
let seq = 0;

export const toasts = {
  get items(): readonly ToastItem[] {
    return items;
  },
  show(
    message: string,
    options: { tone?: ToastTone; action?: ToastAction; timeout?: number } = {},
  ) {
    const item: ToastItem = {
      id: ++seq,
      message,
      tone: options.tone ?? 'info',
      action: options.action,
      timeout: options.timeout ?? (options.action ? 8000 : 4000),
    };
    items = [...items.slice(-3), item];
    return item.id;
  },
  dismiss(id: number) {
    items = items.filter((i) => i.id !== id);
  },
  clear() {
    items = [];
  },
};

/** "Moved to the trash" with an Undo that calls the record's restore route. */
export function toastUndo(message: string, undo: () => Promise<unknown>, done?: string): number {
  return toasts.show(message, {
    action: {
      label: t('common.undo'),
      run: async () => {
        try {
          await undo();
          if (done) toasts.show(done, { tone: 'success' });
        } catch {
          toasts.show(t('error.generic'), { tone: 'error' });
        }
      },
    },
  });
}
