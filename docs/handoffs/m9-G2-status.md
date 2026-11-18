# M9 slice G2 status: independent security and privacy review

Done 2026-11-19. Slice G2 of `docs/handoffs/m9-contracts.md` section 10 (review, small fixes, deploy key passthrough). The review is the section "M9 Professional (G1-G13)" at the end of `docs/security-review.md`; this file lists what changed, what was not checked and the owner questions. `SPEC.md`, `README.md`, `schemas/`, `docs/AGENT-RULES.md` and `docs/OPEN-QUESTIONS.md` are untouched. Slice G1 (e2e specs) worked in `e2e/` at the same time; no path overlaps.

## Findings in one line each
Finding IDs G1 to G13 belong to this review (`docs/security-review.md`); they are not the e2e slice G1.

- **G3 MEDIUM, OPEN, owner decision M9-13:** the subject-access zip of a client carries the whole reading file of another client's session when the first is only mentioned in it (fee, booking reference, summary, question, photos; only names are replaced). Contract section 7 pins the renderer, so nothing was changed. This is the one thing to read first.
- **G1 MEDIUM, fixed:** purging a person left their name in other clients' `intake_notes`, `referral_source` and frozen `reports`.
- **G2 LOW, fixed:** a fee typed with two decimals was refused from about 1e8 up.
- **G4 LOW, fixed:** the service worker cached reports, the retention list, the per-client audit, consent texts and the subject zip.
- **G11 LOW, fixed:** compose and Kubernetes now pass the field key (optional).
- G5 to G10, G12, G13: INFO (see the review).

## What changed
- Fixes: `apps/server/src/entities/purge.ts` and `packages/core/src/api/views/entities.ts` (`PurgeChanges.reports`, optional) for G1; `packages/core/src/domain/professional.ts` (`Fee`) for G2; `apps/web/src/lib/sw-shared.ts` for G4 (the brief said `src/service-worker/sw-shared.ts`; the file is in `src/lib/` and the worker imports it); `deploy/docker-compose.yml`, `deploy/kubernetes/statefulset.yaml`, `deploy/kubernetes/secret.example.yaml`, `docs/DEPLOY.md` for G11.
- Tests (new): `apps/server/src/professional/review-g2-purge.test.ts` (2), `apps/server/src/professional/review-g2-input.test.ts` (12: fee, crafted client/disclaimer/consent-text/session input, ICS injection, a second user, subject-zip entry names and a bearer token, the key in no file or backup, 409 without echo, retention dates and zones); `apps/web/src/lib/sw-shared.test.ts` (+2). The fee and purge tests were run red against the old code first.
- Docs: `docs/security-review.md` (section appended), this file.

## Owner questions (add to `docs/OPEN-QUESTIONS.md`, section "M9 (Professional)")
| # | Question | Recommended default | Status |
|---|---|---|---|
| M9-13 | What may a client's subject-access zip hold from a reading that only MENTIONS the client? Today the whole reading file, including another client's `session` block (fee, booking reference, summary), question, notes and photos; only names are replaced. Pending, rejected and trashed interpretations are a separate question: see M9-9 (its default stays; this review only leans to accepted and live for anything handed to a client, as D13 does for reports). | Mention-only readings dropped (or cut to the lines that name the client); never another client's `session` block or photos. The narrow fix is ready: strip `session` and photos for readings where the client is not the querent. | Open: needs the owner (a contract change in section 7). |
| M9-14 | Keep `GET /api/entities/:id` (decrypted contact) and `GET /api/readings/:id` (a session's fee, booking reference, summary) in the 90-day offline cache like all diary text, or leave them out for clients and sessions? | Keep (the diary rule). | Default in force. |
| M9-15 | The per-entity export (`entity.yaml`, `entity.md`) carries the `client` block (ciphertext contact, plain intake notes). Keep, or drop it there because the subject export is the client's copy? | Keep. | Default in force. |
| M9-16 | Run the monthly retention check when backups are off? Today it follows the backup switch, time and zone. | No. | Default in force. |
| M9-17 | A `v2` field envelope that binds the ciphertext to its entity id (AAD) and a `seshatctl` re-key command? Today: no rotation, no AAD. | Not now. | Default in force. |

## Not checked
- The e2e specs (G1 owns them) and a real browser: print layout, `page.pdf()`, axe at 390 px, the service worker's fetch handler in a browser (the regexes are unit tested, the handler was read).
- The Docker image (no built-in asset changed, so not rebuilt) and a boot of the compose stack with a key: only `docker compose config` (key empty and set) and `kubectl apply --dry-run=client` on the two Kubernetes files were run. `kubeconform` is not in the repository or on this machine; `caddy validate` is unaffected (the Caddyfile did not change).
- PostgreSQL (M11); timing and side channels (out of scope); compressed (`age`/gzip) backups were not scanned for the key (the test scans an uncompressed archive, and the key is in no database page).
- The purge dialog (web) does not yet say that other clients' intake notes and reports are rewritten: the counts are in the result (`changed.reports`, `changed.other_entities`). A string round in en, zh-CN and zh-TW is a follow-up.

## For the orchestrator
- `docs/AGENT-RULES.md` shows as modified in the working tree and is not mine; it was not staged.
- Pre-existing, for MU.0's matrix: `leftSystem` in `entities/page.ts` and the `entity.export` audit read are not filtered by `user_id` (finding G10).
