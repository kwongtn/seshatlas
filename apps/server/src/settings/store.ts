// The settings document (one per user). Stored whole, as `SettingsInput` validated it.
import type { Settings, SettingsInput } from '@seshatlas/core';
import {
  effectiveLocaleChain,
  registerTraditionalizer,
  SettingsInput as SettingsSchema,
} from '@seshatlas/core';
import { toTraditional } from '@seshatlas/core/hant';
import { eq } from 'drizzle-orm';
import type { Config } from '../config.js';
import type { AppContext } from '../context.js';
import { settings } from '../db/schema.js';
import { instanceDoc } from './instance.js';

// Display text that exists only in Simplified Chinese is converted for readers of zh-TW (ADR-0044).
registerTraditionalizer(toTraditional);

export type SettingsDoc = ReturnType<typeof SettingsSchema.parse>;

export function defaultSettings(
  config: Config,
  given: {
    name: string;
    tz: string;
    ui_locale?: SettingsInput['ui_locale'];
    locale_chain?: string[] | undefined;
  },
  defaultDeckId: string | null,
): SettingsDoc {
  return SettingsSchema.parse({
    name: given.name,
    tz: given.tz,
    locale_chain: given.locale_chain ?? config.localeChain,
    ui_locale: given.ui_locale ?? config.uiLocale,
    card_language: 'auto',
    default_deck_id: defaultDeckId,
    default_spread_id: null,
    show_streaks: false,
    redaction_defaults: { clipboard: 'none', file: 'none' },
    bundle_defaults: { template_id: null, max_tokens: 8000 },
    saved_filters: [],
    late_zi_next_day: false,
    redaction_options: {
      keep_birth_data: false,
      keep_locations: false,
      coarsen_dates: null,
      redact_unlinked_names: true,
    },
  });
}

export /*@m11*/async function loadSettings(app: AppContext, userId: string) {
  return await app.db.row(app.db.select().from(settings).where(eq(settings.user_id, userId)));
}

/** A stored document with the defaults of fields added since it was written (M3 settings). */
const withDefaults = (data: unknown): SettingsDoc => {
  const doc = SettingsSchema.parse(data);
  // Optional on the wire, explicit when read: absent means on (ADR-0031).
  return {
    ...doc,
    redaction_options: {
      ...doc.redaction_options,
      redact_unlinked_names: redactsUnlinkedNames(doc),
    },
  };
};

/** Owner exports also replace the names of people who are not linked to the reading (absent = on, ADR-0031). */
export const redactsUnlinkedNames = (doc: Pick<SettingsDoc, 'redaction_options'>): boolean =>
  doc.redaction_options.redact_unlinked_names !== false;

/** The user's settings document, or the configured defaults before setup. */
export /*@m11*/async function settingsDoc(app: AppContext, userId: string | null): Promise<SettingsDoc> {
  const row = userId ? await loadSettings(app, userId) : undefined;
  return row
    ? withDefaults(row.data)
    : defaultSettings(app.config, { name: 'Seshatlas', tz: app.config.defaultTz }, null);
}

/**
 * The chain that resolves pack text for this user (ADR-0020): card language, else interface language,
 * then English, then `deckLocales[0]`. The stored `locale_chain` is not read. Deck-bound text is
 * completed with `withDeckLocale` where the deck is known.
 */
export /*@m11*/async function localeChain(
  app: AppContext,
  userId: string | null,
  deckLocales?: readonly string[],
): Promise<string[]> {
  const s = await settingsDoc(app, userId);
  return effectiveLocaleChain({
    ui_locale: s.ui_locale,
    card_language: s.card_language,
    deck_locales: deckLocales,
  });
}

export /*@m11*/async function settingsView(
  app: AppContext,
  row: NonNullable<Awaited<ReturnType<typeof loadSettings>>>,
  icsUrl: string | null,
): Promise<Settings> {
  // `backup_*` belong to the instance since MU.1; the per-person document keeps the fields so clients do not change (shim).
  const { backup_enabled, backup_time, backup_keep } = await instanceDoc(app);
  return {
    ...withDefaults(row.data),
    backup_enabled,
    backup_time,
    backup_keep,
    ics_feed_url: icsUrl,
    providers: app.config.providers,
    updated_at: row.updated_at,
  };
}
