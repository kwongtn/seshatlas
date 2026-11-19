// pino logger. Never log bodies, cookies, tokens or passphrases (docs/IMPLEMENTATION.md §6); request
// lines carry method, path (no query: the ICS token travels there), status and duration only.
import { pino } from 'pino';

export type Logger = pino.Logger;

export const REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  '*.passphrase',
  '*.token',
  '*.csrf_token',
  '*.cookie',
  '*.contact',
  // MU (ADR-0116, T17): invitation and reset tokens, and the names of people; a log line carries the account id only
  '*.invite',
  '*.reset_token',
  '*.username',
  '*.display_name',
  '*.current',
  '*.body',
  'body',
];

export function createLogger(level: string, destination?: pino.DestinationStream): Logger {
  return pino(
    {
      level,
      base: null,
      redact: { paths: REDACT_PATHS, censor: '[redacted]' },
    },
    destination,
  );
}
