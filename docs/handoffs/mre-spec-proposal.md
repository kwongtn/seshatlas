# MRE proposal for SPEC.md: the compute setting and the two case tables

Status: proposal for the owner, drafted 2026-11-12. **Nothing here is applied.** SPEC.md, README.md and `schemas/` are untouched (AGENT-RULES, "Files you must not damage").
Source: `docs/ideas/mre-reverse-engineer.md` sections 6.5.3, 6.8 and 11 ("SPEC touch points still NOT authorised"), question 14 (the owner's "implement MRE" took the default: accept the shape of 6.5.3), and
`docs/handoffs/mre-contracts.md` section 8 (the names). The code is built to this proposal and works without the SPEC change; the decision is recorded in ADR-0101.
The four points the plan listed as not authorised are: (1) the compute key and Settings switch, (2) any new pack kind (none is proposed), (3) SPEC data-model entries for the two case tables, (4) a capabilities field.
The words "implement MRE" are not an authorisation to edit SPEC.md. Edits SE1 to SE6 ("SPEC edit"; not to be confused with the build briefs S1 to S4 of the contract) are the text for the owner to approve, apply or change; they are independent of each other.

How to use this file: each edit says **where** and gives the **exact text**. Every `old` string occurs exactly once in the current SPEC.md (checked 2026-11-12 with `grep -c`). The fences use four backticks. Paste only what is inside them.

## Summary

| Edit | Where | What | Needed? |
|---|---|---|---|
| SE1 | 14.8 Configuration | Five `SESHATLAS_COMPUTE_SERVER_*` variables | Needed for the operator key (plan question 14) |
| SE2 | 14.8, after the table | The rule of the switch and where capabilities are reported (`GET /api/rectify/capabilities`) | Needed with SE1 |
| SE3 | 5.13 Settings row | `compute.server` joins the settings groups | Needed with SE1 |
| SE4 | 5.13 table | Two records: `RectificationCase`, `RectificationCaseRevision` | The data-model entry (plan point 3) |
| SE5 | 14.2 Storage | The two tables in the list of tables added while building | Needed with SE4 |
| SE6 | 14.3 Mirror | One clause: the saved versions of a case travel as marker blocks | Recommended (the code does it; the current text is silent) |

Not changed, on purpose: the MRE row of section 16 (it already says "every input optional" and names the runners and the setting); 6.6 and Appendix A.9 (the `rectification` adapter and `questionnaire` are already there; the data
files are checked in code, as the chart-data packs are, so no JSON Schema file is needed); 5.9 and A.10 (`reliability` is already there); section 17 (no new open question); section 11 (MCP exposes nothing of MRE, and the
contract keeps it that way).

## SE1. Section 14.8: the operator variables

**Where:** the table of 14.8, after the row of `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT`.

**old:**

````text
| `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT` | `true` | Loopback OAuth redirect URIs match on any port (RFC 8252 §7.3, §11.1); `false` matches the registered port exactly |
````

**new:**

````text
| `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT` | `true` | Loopback OAuth redirect URIs match on any port (RFC 8252 §7.3, §11.1); `false` matches the registered port exactly |
| `SESHATLAS_COMPUTE_SERVER_ENABLED` | `true` | Whether the server may run the heavy searches of the Reverse engineer section (MRE, §16) on request. `false` turns server-side compute off for everyone (a hosted deployment): the derive routes answer `COMPUTE_DISABLED`, the web hides the server runner, and a step that needs the server (the Swiss ephemeris) is listed as unavailable. The browser still computes everything it can. It wins over the person's switch |
| `SESHATLAS_COMPUTE_SERVER_MAX_JOB_SECONDS` | `60` | A server derive whose estimate is above this is refused with `COMPUTE_TOO_LARGE` and an offer to run it in the browser; a running job is stopped at this limit |
| `SESHATLAS_COMPUTE_SERVER_MAX_CONCURRENT` | `1` | Server derives running at once in the whole process; the next one answers `COMPUTE_BUSY` with `Retry-After` |
| `SESHATLAS_COMPUTE_SERVER_PER_USER_CONCURRENT` | `1` | Server derives running at once for one user |
| `SESHATLAS_COMPUTE_SERVER_JOBS_PER_DAY` | `50` | Server derives one user may start per local day (the owner's zone); the next answers `COMPUTE_BUSY` |
````

## SE2. Section 14.8: the person's switch and the capabilities report

**Where:** a new paragraph after the table of 14.8 and before the heading "14.9 Licence and source offer". Insert after the table's last row (`SESHATLAS_LOG_LEVEL`).

**old:**

````text
| `SESHATLAS_LOG_LEVEL` | `info` | |

### 14.9 Licence and source offer
````

**new:**

````text
| `SESHATLAS_LOG_LEVEL` | `info` | |

**Server-side compute (MRE, §16).** The Reverse engineer section computes in a browser Web Worker by default and on the server only as a fallback runner. Two switches decide whether the server runner exists: the operator variable `SESHATLAS_COMPUTE_SERVER_ENABLED` (above) and the person's `compute.server` setting (§5.13, default on, effective only while the operator allows it). When either is off, every derive route answers `COMPUTE_DISABLED` (HTTP 403), `GET /api/rectify/capabilities` reports `compute.server.available: false` with the reason (`operator_enabled`, `person_enabled`), and no heavy search runs on the server. The other routes of the section (cases, answers, packs) work either way. Before any run, in either runner, the web shows where it will run and a calibrated estimate, with progress and a cancel button.

### 14.9 Licence and source offer
````

## SE3. Section 5.13: the Settings row

**Where:** the Settings row of 5.13 (the last clause before the MCP switch).

**old:**

````text
the active guide pack per scope (`guide_packs`, §6.10), the MCP switch (default off, §11.1), MCP clients and their scopes. |
````

**new:**

````text
the active guide pack per scope (`guide_packs`, §6.10), whether the server may run the heavy searches of the Reverse engineer section for this person (`compute.server`, default on, §14.8), the MCP switch (default off, §11.1), MCP clients and their scopes. |
````

## SE4. Section 5.13: the two case records

**Where:** the table of 5.13, after the `PersonalAnnotation` row.

**old:**

````text
The person's private marginalia on pack content (§6.4); one per `(kind, pack_id, ref, locale)`. |
````

**new:**

````text
The person's private marginalia on pack content (§6.4); one per `(kind, pack_id, ref, locale)`. |
| **RectificationCase** | `id, user_id, entity_id?, title, answers, settings, engine_version, packs, selection?, notes, status (open\|adopted\|archived), summary?, input_hash?, revision, created_at, updated_at, updated_ms, deleted_at`. A rectification case (milestone MRE, §16). `answers` is a JSON map from a question (and, for a repeatable one, `#n`) to the person's answer: state (`answered`, `skipped`, `unknown`, `declined`, `cleared`), value, precision, confidence, time, and the last five previous states. The answers and the settings (date range, up to five places, gender, civil-time rules, schools, ignored answers, runner order) are the only stored truth: candidate windows, scores and the next question are a pure function of them and of the engine and pack versions, so they are never stored. `summary` is a small recomputable cache (counts and the three narrowest windows) that carries the `input_hash` of what it was computed from; a case whose engine version or pack hash differs from today's shows as stale. `entity_id` is set null when the person is purged (the case is detached and its notes scrubbed). Soft-deletable (§8.3). |
| **RectificationCaseRevision** | `id, case_id, revision, snapshot (JSON: answers, settings, packs, engine_version, selection, and for an Adopt the person's previous birth data), reason (leave\|manual\|upgrade\|adopt\|before_restore), created_at`. Written on leaving the case, "save a version", an engine or pack upgrade, and Adopt; the previous birth data of an Adopt is restored from here. |
````

## SE5. Section 14.2: the tables list

**Where:** the sentence "Added while building" in 14.2.

**old:**

````text
`permission_requests` and `client_scope_usage` (step-up permission requests and per-scope use, §11.1).
````

**new:**

````text
`permission_requests` and `client_scope_usage` (step-up permission requests and per-scope use, §11.1), `rectification_cases` and `rectification_case_revisions` (the Reverse engineer section's saved cases and their versions, §5.13). Both tables are in the backup like every other table.
````

## SE6. Section 14.3: the saved versions of a case in the mirror

**Where:** the sentence about `cases/` in 14.3.

**old:**

````text
and the person's answers as a fenced YAML list in the body.
````

**new:**

````text
and the person's answers as a fenced YAML list in the body; the saved versions of the case follow as marker blocks, so that a restored mirror can still undo an Adopt.
````

## What the code does in the meantime

- The five variables are read in `apps/server/src/config.ts` exactly as named; the person's switch is `settings.compute.server` (an additive, optional group of the settings document, like `beginner_mode`).
- `GET /api/rectify/capabilities` reports the state. It is a new route of the section, not a field of the session response (plan point 4 asked for "a capabilities field in the session or config response"; a route of its own keeps the shared
  session shape unchanged). If the owner prefers the field in the session response, only the web store changes.
- ADR-0101 records these as deviations from SPEC 14.8 and 5.13 until the owner decides, in the way ADR-0045 recorded `method_packs` before SPEC listed it.
- If the owner changes a name (a variable, the setting, a table column), the contract in `docs/handoffs/mre-contracts.md` section 5 and 8 is the one place to change; the code reads the names from `packages/core/src/rectify/types.ts` (`COMPUTE_ENV`).
