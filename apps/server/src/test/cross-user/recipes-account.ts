// Cross-user recipe of `DELETE /api/me` (MU.5b). The route names no id and can only end the account of the session that sends it,
// so the attack is the one that matters: B types B's own username with the WRONG passphrase (a stolen cookie, a borrowed browser)
// and nothing may change. The answers that succeed are in account/account.test.ts (three accounts, byte for byte).
import type { Recipe } from './engine.js';
import type { Area } from './known-holes.js';

const WRONG: Recipe = {
  expect: 'refused:401',
  code: 'AUTH_FAILED',
  control: 'none',
  digest: 'strict',
  attack: () => ({ json: { passphrase: 'not the passphrase at all', confirm: 'bea' } }),
  note: 'a session without the passphrase cannot delete the account; the typed username is right, the passphrase is not, and the database is identical afterwards',
};

export const area: Area = {
  recipes: { 'DELETE /api/me': WRONG },
  holes: {},
};
