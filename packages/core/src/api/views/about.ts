// What the About page needs: the licence, where the source of this running version is, and the build.
import { z } from 'zod';

/** A third-party work the app must credit on the About page (docs/LICENSING.md). */
export const AboutCredit = z.object({
  id: z.string(),
  name: z.string(),
  holder: z.string(),
  url: z.url(),
  license: z.string(),
});
export type AboutCredit = z.infer<typeof AboutCredit>;

export const AboutInfo = z.object({
  license: z.literal('AGPL-3.0-or-later'),
  /** Same-origin path of the licence text served by this server. */
  license_path: z.string(),
  /** Where the person running this server offers its source (AGPL section 13); null = not set. */
  source_url: z.url().nullable(),
  version: z.string(),
  /** The commit this build was made from, when the build knows it. */
  commit: z.string().nullable(),
  /** Third-party credits to show (ADR-0054). Optional so older copies parse. */
  credits: z.array(AboutCredit).optional(),
});
export type AboutInfo = z.infer<typeof AboutInfo>;
