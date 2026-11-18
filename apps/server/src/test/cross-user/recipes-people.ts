// Cross-user recipes of the People routes (MU.2). Every one of them is an instance route: the second account is a member and the
// dispatcher answers 403 ADMIN_ONLY before the handler, the params or the body are read. The admin side is in people/people.test.ts
// (the answers) and admin-attacker.test.ts (an administrator against everything else: the admin has no content route).
import type { Attack, Recipe } from './engine.js';
import type { Area } from './known-holes.js';

/** A well-formed id nobody holds: the refusal comes first, so the id is never looked up. */
const ID = '018f0000-0000-7000-8000-000000000000';

const ADMIN = (what: string, attack: () => Attack = () => ({})): Recipe => ({
  expect: 'refused:403',
  code: 'ADMIN_ONLY',
  control: 'none',
  attack,
  note: `${what} is an instance route: a member is refused; no per-user data is reached`,
});

export const area: Area = {
  recipes: {
    'GET /api/people': ADMIN('the account list'),
    'POST /api/people/invites': ADMIN('creating an invitation', () => ({
      json: { role: 'member' },
    })),
    'GET /api/people/invites': ADMIN('the invitation list'),
    'DELETE /api/people/invites/:id': ADMIN('withdrawing an invitation', () => ({
      params: { id: ID },
    })),
    'PATCH /api/people/:id': ADMIN('changing an account', () => ({
      params: { id: ID },
      json: { status: 'disabled' },
    })),
    'DELETE /api/people/:id': ADMIN('removing an account', () => ({
      params: { id: ID },
      json: { passphrase: 'a long enough passphrase', confirm: 'ada' },
    })),
    'POST /api/people/:id/reset-link': ADMIN('issuing a reset link', () => ({
      params: { id: ID },
    })),
    'POST /api/invites/accept': {
      expect:
        'exempt:public: accepting an invitation creates an account; every failure of the token answers one INVITE_INVALID (people/people.test.ts)',
    },
    'POST /api/reset/accept': {
      expect:
        'exempt:public: using a reset link sets a passphrase; every failure of the token answers one INVITE_INVALID (people/people.test.ts)',
    },
    // The sender dismisses the notice of its OWN account. It names no id, writes only if the sender has a pending reset line, and
    // answers a constant: nothing of the other account can come back or change.
    'POST /api/reset/dismiss': {
      expect: 'no-canary',
      control: 'ok',
      digest: 'foreign-only',
      note: 'the sender dismisses ITS OWN reset notice (a no-op without one); the request carries no id and the answer is a constant',
    },
  },
  holes: {},
};
