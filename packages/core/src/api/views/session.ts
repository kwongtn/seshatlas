// Session, setup and login (docs/IMPLEMENTATION.md §6). Single user, passphrase only.
import { z } from 'zod';
import { IanaTz, Locale } from '../../domain/common.js';
import { UiLocale } from '../../domain/settings.js';

/**
 * Every state carries a CSRF token (a pre-session one before login), because setup and login are
 * state-changing too.
 */
/** The roles of an account (MU, ADR-0116). Read from the database on every request, never from the cookie. */
export const Role = z.enum(['admin', 'member']);
export type Role = z.infer<typeof Role>;

/** The rule a username follows, in words (the 422 detail and the form hint). */
export const USERNAME_RULE = '3 to 32 characters: a to z, 0 to 9, dot, dash and underscore';

/** The form a username is compared in: trimmed, compatibility-normalised, lower case. Usernames are stored in this form. */
export const foldUsername = (s: string): string => s.trim().normalize('NFKC').toLowerCase();

/** True for a folded username that follows the rule. */
export const isUsername = (s: string): boolean => /^[a-z0-9._-]{3,32}$/.test(s);

export const SessionInfo = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('needs_setup'),
    csrf_token: z.string(),
    /** Setup needs the one-time code from the server log or SESHATLAS_SETUP_TOKEN (ADR-0014). */
    setup_code_required: z.boolean(),
  }),
  z.object({
    state: z.literal('logged_out'),
    csrf_token: z.string(),
    /** Two or more accounts can log in, so the login form must ask for the username (MU.1). */
    username_required: z.boolean().optional(),
  }),
  z.object({
    state: z.literal('logged_in'),
    csrf_token: z.string(),
    user: z.object({
      /** The account id: the browser namespaces its personal keys with it and clears them when it changes (MU.3). Optional so older fixtures parse. */
      id: z.string().optional(),
      name: z.string(),
      ui_locale: UiLocale,
      /** The login name and the role (MU.1); optional so older fixtures still parse. */
      username: z.string().optional(),
      role: Role.optional(),
    }),
    /** Agent-written interpretations waiting in the pending queue (the badge); M4. */
    pending_count: z.int().min(0).optional(),
    /** Approved apps that were refused for lack of a permission and wait for the owner (ADR-0030). */
    permission_request_count: z.int().min(0).optional(),
    /** An administrator reset this passphrase with a link and the person has not dismissed the notice yet (MU.2). */
    reset_notice: z.object({ at: z.string() }).optional(),
    /** Where the diary is stored (M11). Only the engine, never a host or a login. Absent on an older server: the dialogs then take SQLite. */
    storage: z.enum(['sqlite', 'postgres']).optional(),
  }),
]);
export type SessionInfo = z.infer<typeof SessionInfo>;

const codePoints = (s: string) => [...s].length;

/** At least 12 characters (code points); capped so hashing cost stays bounded. */
export const Passphrase = z
  .string()
  .refine((s) => codePoints(s) >= 12, {
    message: 'Use at least 12 characters',
    params: { code: 'PASSPHRASE_TOO_SHORT' },
  })
  .refine((s) => codePoints(s) <= 512, {
    message: 'Use at most 512 characters',
    params: { code: 'PASSPHRASE_TOO_LONG' },
  });

export const SetupBody = z.strictObject({
  name: z.string().trim().min(1).max(100),
  passphrase: Passphrase,
  /** The browser's zone (`Intl.DateTimeFormat().resolvedOptions().timeZone`). */
  tz: IanaTz,
  ui_locale: UiLocale.default('en'),
  /** Default: `SESHATLAS_LOCALE_CHAIN`. */
  locale_chain: z.array(Locale).min(1).max(10).optional(),
  /** Required when the session state says `setup_code_required`. */
  setup_code: z.string().max(256).optional(),
});
export type SetupBody = z.input<typeof SetupBody>;

/**
 * No minimum here: a wrong passphrase gets the same generic AUTH_FAILED as any other. `username` may be left out while
 * exactly one account can log in; with two or more it is required (`username_required` in the session state).
 */
export const LoginBody = z.strictObject({
  username: z.string().max(64).optional(),
  passphrase: z.string().min(1).max(2048),
});
export type LoginBody = z.input<typeof LoginBody>;

/** `POST /api/session/passphrase` (server agent, additive): needs the current passphrase. */
export const ChangePassphraseBody = z.strictObject({
  current: z.string().min(1).max(2048),
  passphrase: Passphrase,
});
export type ChangePassphraseBody = z.input<typeof ChangePassphraseBody>;

export const IcsFeed = z.object({ url: z.string().nullable() });
export const IcsFeedQuery = z.strictObject({ token: z.string().min(16).max(256) });
