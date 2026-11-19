// Cross-user recipe of "Download my data" (MU.5a): GET /api/me/export names no id and no account, so the attack is the plain
// request from the second account. What it must not do is hand over anything of the first account or change a row of it. The
// zip is compressed, so the canary scan of this matrix cannot read it: canaries.test.ts unzips the download of both accounts
// and scans every entry (names and contents) for the other's canaries and ids.
import type { Area } from './known-holes.js';

export const area: Area = {
  recipes: {
    'GET /api/me/export': {
      expect: 'no-canary',
      control: 'ok',
      digest: 'foreign-only',
      note: 'the sender downloads its OWN account; it writes one audit row of its own (account.export). The body is a zip: canaries.test.ts scans the unzipped files of A and B for each other',
    },
  },
  holes: {},
};
