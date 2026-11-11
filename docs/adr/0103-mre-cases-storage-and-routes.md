# ADR-0103: MRE cases - repository, autosave, history, upgrade revision (MRE.2, brief D1)

Status: accepted, 2026-11-12. Brief D1 of the MRE build ([contract](../handoffs/mre-contracts.md) sections 4.1, 5, 6; [ADR-0101](0101-mre-contract.md)). Tables are S2's migration 0012. `SPEC.md`, `README.md` and `schemas/` were NOT touched.

## Decisions

1. **One door.** Every read and write of a case goes through `apps/server/src/rectify/store.ts`; the handlers in `cases.ts` only call it. `ownCase(req, id, { live })` is the only way a handler gets a row: `where id = ? and user_id = ?`, so another user's
   case, an unknown id and (with `live`) a trashed case are the same `NOT_FOUND`. A trashed case can be read (the trash view needs it) but never edited. The public functions are `async` (AGENT-RULES, portability); a transaction body stays synchronous.
2. **Autosave is one transaction that re-reads the case.** `PATCH` merges answers by key into the row as it is inside the transaction, never into a copy read earlier, so two tabs cannot erase each other's keys: last write wins per key, no `If-Match` (contract 6.1).
   A patch that changes nothing (same title, same answer state) writes nothing, not even `updated_at`.
3. **An answer keeps its last five states.** A replaced answer moves to the front of `history` and the sixth is dropped. An identical new state (same state, value, precision, confidence) is not a change. `undo` makes `history[0]` current and drops it;
   the displaced current is not pushed, so repeated undo walks back. Undo without history is a no-op.
4. **`answer_count` counts `answered` only.** A skipped, unknown, declined or cleared answer is inert (contract 4.1) and not a number the person gave.
5. **The summary is dropped when it stops describing the case.** `summary` and `input_hash` are set to null when an answer changes or when `range`, `places`, `gender`, `civil`, `schools`, `ignored_answers`, `soft` or `max_charts` change (the settings that enter
   `input_hash`; `runner_order` and `tz_source` do not). Title, notes, selection, status and entity link keep it. `stale` is computed on every read from the engine version and the pack hash and is never stored.
6. **The upgrade revision.** The first `PATCH` after `RECTIFY_ENGINE_VERSION` or the recorded pack's installed hash changed writes one `upgrade` revision holding the old state, then sets the case to today's versions and drops its summary. A `GET`, a list and an
   undo never write it. A recorded pack that is no longer installed is left alone (not stale, not rewritten). The rule runs inside the patch transaction, so a refused patch writes no revision.
7. **Revisions come from one function.** `writeRevision(app, tx, row, reason, extra?)` numbers per case from `rectification_cases.revision`, stores the snapshot (`extra.previous_birth` is for Adopt) and, over `max_revisions_per_case`, drops the oldest `leave`
   first, then the oldest of any kind, never the new one. Numbers are never reused. D2 (versions) and A2 (adopt) call it.
8. **Validation at the door.** Answers are checked against the case's recorded pack when it can be loaded: the value kind must be in `PREDICATE_VALUE_KINDS` for the question's predicate and a `choice` must be one of the question's `options` (`VALIDATION_FAILED`,
   findings `ANSWER_VALUE_KIND`, `ANSWER_OPTION_UNKNOWN`; the finding never repeats the value). An answer to a question the pack lacks is kept. A soft question's kinds are not checked here (SO1). A range outside 1900-2030 is `RANGE_OUT_OF_SPAN`; an unknown or
   foreign `entity_id` is `REFERENCE_INVALID` (`ENTITY_UNKNOWN`; a trashed person of the same user is fine); more than 200 answers is `ANSWERS_TOO_MANY`; more than `max_case_bytes` of JSON is `PAYLOAD_TOO_LARGE`.
9. **The list** is newest change first on `(updated_ms, id)` with a keyset cursor bound to the filter it was made with (`BAD_REQUEST` otherwise), using the Drizzle builder only.
10. **Logs and audit hold no case data.** Only `rectify.case.create` is audited here, with empty details and the case id as target; autosave is not audited.

## Consequences
- D2's trash, versions and summary routes, and A2's adopt, import `ownCase`, `caseView`, `caseSummary`, `answerCount`, `staleOf`, `caseRow`, `writeRevision` from `store.ts` and replace their stubs whole.
- Pack-aware answer checks start working when E6 replaces the `loadQuestionPack` stub; until then they find nothing to check.
