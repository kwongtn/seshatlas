// Names for what a western chart holds. They come from the method pack's data (the payload carries them in
// `labels`), so a pack that renames a body or an aspect shows its own words; a payload stored before `labels`
// existed falls back to the built-in names. Nothing here interprets anything.
import { DEFAULT_WESTERN_DATA, type WesternPayload } from '@seshatlas/core';
import { i18n, zhText } from '../i18n/index.svelte.js';

type Names = Readonly<Record<string, string>>;
export type WesternLabels = WesternPayload['labels'] | undefined;

/** A name in the interface language (or `locale`, a chart language): the locale's own, a Traditional rendering of the Simplified one, English, then any. */
export function pickName(
  names: Names | undefined,
  locale: string = i18n.locale,
): string | undefined {
  if (!names) return undefined;
  const zh = names['zh-CN'] ?? names.zh;
  return (
    names[locale] ??
    (locale.startsWith('zh') && zh ? zhText(zh, locale) : undefined) ??
    names.en ??
    Object.values(names)[0]
  );
}

export const bodyName = (labels: WesternLabels, id: string, locale?: string): string =>
  pickName(
    labels?.bodies[id] ?? DEFAULT_WESTERN_DATA.bodies.find((b) => b.id === id)?.names,
    locale,
  ) ?? id;

/** Aspect names are written lower-case in the pack data ("square"); the interface shows them capitalised. */
export const capitalized = (name: string, locale: string = i18n.locale): string =>
  name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);

export const aspectName = (labels: WesternLabels, id: string, locale?: string): string =>
  capitalized(
    pickName(
      labels?.aspects[id] ?? DEFAULT_WESTERN_DATA.aspects.find((a) => a.id === id)?.names,
      locale,
    ) ?? id,
    locale,
  );
