// Tones: the semantic colour names a scene node carries (never a hex). The app maps a tone to a CSS token
// (`TONE_VAR`, so `light-dark()` follows the theme); a FILE gets literal #rrggbb from `TONE_PALETTE`, because `var()`
// and `light-dark()` do not survive other tools. The light and dark columns are the app's tokens
// (apps/web/src/lib/styles/tokens.css; a test compares them); `print` is black on white with greys instead of hues.

export const TONES = [
  'paper',
  'face',
  'fill.sign.alt',
  'ink',
  'muted',
  'faint',
  'line',
  'line.strong',
  'aspect.conjunction',
  'aspect.sextile',
  'aspect.square',
  'aspect.trine',
  'aspect.opposition',
  'aspect.minor',
  // 紫微 四化 (ADR-0065): the conventional hues of the practice; the character (禄 权 科 忌) always carries the meaning too.
  'mutagen.lu',
  'mutagen.quan',
  'mutagen.ke',
  'mutagen.ji',
  // 五行 (ADR-0067): the five element colours of the 八字 pictures; the element character is always drawn with them.
  'element.wood',
  'element.fire',
  'element.earth',
  'element.metal',
  'element.water',
  // Transit ring and its lines (ADR-0066): a deep blue, never the only cue (the ring outline and the dash tell them from natal).
  'transit',
  // The reference chart under the wheel (ADR-0093): a cool grey at 3:1 or more; the dash, the thin width and the displacement ticks tell it from the live chart.
  'ghost',
] as const;
export type Tone = (typeof TONES)[number];

export const THEMES = ['light', 'dark', 'print'] as const;
export type Theme = (typeof THEMES)[number];

export const TONE_PALETTE: Readonly<Record<Tone, Readonly<Record<Theme, string>>>> = {
  paper: { light: '#f4ecdf', dark: '#1b1814', print: '#ffffff' },
  face: { light: '#fbf7f0', dark: '#25211c', print: '#ffffff' },
  'fill.sign.alt': { light: '#ebe1d0', dark: '#141210', print: '#ededed' },
  ink: { light: '#2a2420', dark: '#ede4d4', print: '#000000' },
  muted: { light: '#5b5147', dark: '#b8ac9b', print: '#3a3a3a' },
  faint: { light: '#8a7e70', dark: '#7d7264', print: '#666666' },
  line: { light: '#ddd2c0', dark: '#38322a', print: '#cccccc' },
  'line.strong': { light: '#837462', dark: '#7f7464', print: '#595959' },
  'aspect.conjunction': { light: '#2a2420', dark: '#ede4d4', print: '#000000' },
  'aspect.sextile': { light: '#34508a', dark: '#a3b8e6', print: '#262626' },
  'aspect.square': { light: '#9a3223', dark: '#f0a492', print: '#000000' },
  'aspect.trine': { light: '#3b6233', dark: '#a9cf99', print: '#000000' },
  'aspect.opposition': { light: '#7d5112', dark: '#e8c27e', print: '#1a1a1a' },
  'aspect.minor': { light: '#8a7e70', dark: '#7d7264', print: '#595959' },
  'mutagen.lu': { light: '#9a3223', dark: '#f0a492', print: '#000000' },
  'mutagen.quan': { light: '#34508a', dark: '#a3b8e6', print: '#262626' },
  'mutagen.ke': { light: '#3b6233', dark: '#a9cf99', print: '#404040' },
  'mutagen.ji': { light: '#2a2420', dark: '#ede4d4', print: '#000000' },
  // The app's `--c-wood` ... `--c-water` (aliases of success, danger, warning, ink-muted and accent); print keeps five greys.
  'element.wood': { light: '#3b6233', dark: '#a9cf99', print: '#4a4a4a' },
  'element.fire': { light: '#9a3223', dark: '#f0a492', print: '#000000' },
  'element.earth': { light: '#7d5112', dark: '#e8c27e', print: '#6b6b6b' },
  'element.metal': { light: '#5b5147', dark: '#b8ac9b', print: '#333333' },
  'element.water': { light: '#34508a', dark: '#a3b8e6', print: '#1f1f1f' },
  transit: { light: '#263d6d', dark: '#c2d1f0', print: '#4d4d4d' },
  ghost: { light: '#6b7a90', dark: '#7a89a1', print: '#7a7a7a' },
};

/** The app token each tone is drawn with on screen (`var(--c-...)`). */
export const TONE_VAR: Readonly<Record<Tone, string>> = {
  paper: '--c-paper',
  face: '--c-paper-raised',
  'fill.sign.alt': '--c-paper-sunken',
  ink: '--c-ink',
  muted: '--c-ink-muted',
  faint: '--c-ink-faint',
  line: '--c-line',
  'line.strong': '--c-line-strong',
  'aspect.conjunction': '--c-ink',
  'aspect.sextile': '--c-accent',
  'aspect.square': '--c-danger',
  'aspect.trine': '--c-success',
  'aspect.opposition': '--c-warning',
  'aspect.minor': '--c-ink-faint',
  'mutagen.lu': '--c-danger',
  'mutagen.quan': '--c-accent',
  'mutagen.ke': '--c-success',
  'mutagen.ji': '--c-ink',
  'element.wood': '--c-wood',
  'element.fire': '--c-fire',
  'element.earth': '--c-earth',
  'element.metal': '--c-metal',
  'element.water': '--c-water',
  transit: '--c-accent-strong',
  ghost: '--c-ghost',
};

export const isTone = (x: unknown): x is Tone => (TONES as readonly unknown[]).includes(x);
