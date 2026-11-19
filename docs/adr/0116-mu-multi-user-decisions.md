# ADR-0116: MU Multi-user: the decisions that fix the design (accounts, isolation, honest limits)

Status: accepted, 2026-11-19, on the owner's instruction "implement M9 and MU respectively, but in sequence" with the plan's recommended defaults standing (the pattern of decisions 29 and 30). The contract is [docs/handoffs/mu-contracts.md](../handoffs/mu-contracts.md); the plan is [docs/ideas/multi-user.md](../ideas/multi-user.md). `SPEC.md`, `README.md` and `schemas/` are NOT touched.

## Decision
1. **Option A with the identities seam of C**: local accounts that an admin invites (username and passphrase, roles `admin` and `member`), one database, one data directory, every journal private to its owner, even from the admin inside the app (P7). The admin has no content route, no "view as", no impersonation.
2. **Isolation is proved three ways**, each independent of the others: ownership checks in every store with one uniform 404, a static guard (`scripts/check-user-scope.mjs`) that fails on an unscoped statement, and a cross-user matrix generated from the route table that fails when a route has no attack recipe.
3. **No per-user encryption in v1.** The operator can read the files and an admin passphrase reset can take an account over. The UI and `docs/DEPLOY.md` say so. A reset revokes sessions and MCP tokens, tells the member and writes an audit event the member sees.
4. **Everything shipped behind `SESHATLAS_MAX_USERS`, default 1, until the security review (MU.6) passed; the default is now 10 (2026-11-19, no HIGH or MEDIUM open).** With 10 a one-person instance changes only in the web: the administrator sees a quiet People section and an Account section in Settings; the login screen, first run and every API answer are the same, and no username field shows until a second account exists. `SESHATLAS_MAX_USERS=1` keeps the one-person diary with no People screen and no invitations.
7. **A reset link needs the administrator's passphrase** (step-up), like a role change or an administrator invitation (MU.6 finding MU6-1: a stolen administrator cookie alone could otherwise take any account over). The reset takeover limit of decision 3 stays and is stated in the UI.
5. **`access`, not `scope`**, names the per-route field (`scope` already means an OAuth grant scope).
6. **Pack import is admin only**, and `replace` is refused for an id@version that a reading pins. Per-user private packs, sharing, groups and SSO are not built.

## Why
The product promise is a private diary; an app role cannot beat file access, so honesty about the operator is part of the design. One missed user filter would let one person read another's journal (161 routes, 228 query sites on user tables in the code today), so the proof is structural and generated, not a review checklist. The M9 tables were written with `user_id` from the first migration, so no data moves.

## Consequences
- The 12 `currentUser()` sites, the four unscoped `settings` reads, `ownerTz()`, the single-user mirror and backup settings, and the OAuth client rewrite are removed in MU.1 to MU.5 (contract section 2).
- A person who forgets nothing: logins on a shared browser clear the previous user's drafts and caches (contract 3.13).
- Open for the owner: OPEN-QUESTIONS MU-1 to MU-8 (the plan's questions, defaults in force) and those raised while building.
