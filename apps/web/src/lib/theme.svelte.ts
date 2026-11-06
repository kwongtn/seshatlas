// Light/dark/auto. `auto` follows prefers-color-scheme; the choice is a per-device convenience.
import { readJson, removeKey, writeJson } from './storage.js';

export type ThemeChoice = 'auto' | 'light' | 'dark';

let choice = $state<ThemeChoice>(readTheme());

function readTheme(): ThemeChoice {
  // `readJson` guards every access: even `typeof localStorage` throws where the browser blocks site data (review P6).
  const v = readJson<string>('theme');
  return v === 'light' || v === 'dark' ? v : 'auto';
}

export const theme = {
  get choice(): ThemeChoice {
    return choice;
  },
  set choice(value: ThemeChoice) {
    choice = value;
    const root = document.documentElement;
    if (value === 'auto') {
      delete root.dataset.theme;
      removeKey('theme');
    } else {
      root.dataset.theme = value;
      writeJson('theme', value);
    }
  },
};
