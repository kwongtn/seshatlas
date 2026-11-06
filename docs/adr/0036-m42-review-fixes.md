# ADR-0036: M4.2 review fixes (K1 to K9)

Status: accepted, 2026-11-04 (independent review of owner decisions 17 to 20; findings and tests in `docs/security-review.md`,
"M4.2 independent review"). Amends [ADR-0030](0030-step-up-permissions.md) (the mute), [ADR-0031](0031-redact-unlinked-names-in-owner-exports.md)
and [ADR-0033](0033-m41-review-fixes.md) (the relevance filter), [ADR-0034](0034-case-insensitive-name-redaction.md) (what "any case"
means). No decision of the owner is reversed; no schema change.

## What changed, and why

1. **"Do not ask again for 24 hours" is the app's** (`oauth/permissions.ts`, `recordPermissionRequest`, K1). The mute lived on one
   request row, i.e. on one set of missing scopes, so an app muted for `readings:read` was queued again the moment another tool
   needed `stats:read` (up to 11 more rows). The screen says "{app} is not queued again for 24 hours". A refusal now queues
   nothing while any request of that app is muted. The call is still refused; a grant of the muted request lifts the mute.
2. **Case-insensitive also for ß and Turkish İ/ı** (`redaction/names.ts`, `fold`, K4). Simple case folding does not know that the
   capital of `Weiß` is `WEISS` or that `İSMAİL` is `Ismail` in capitals. Both letters now fold to the letters a keyboard
   without them types (`ß`→`ss`, `ẞ`→`SS`, `İ`→`I`, `ı`→`i`), in the term and in the text alike, so `termBody`, the relevance
   pre-check and the redactor keep agreeing. Not folded: Greek polytonic capitals, Cherokee, `ǰ`, and the decomposed lower case of
   `İ` (`i` + U+0307), which only JavaScript's own `toLowerCase` produces.
3. **The relevance filter mirrors the redactor** (`llm/relevant.ts`, K6 to K8). It stands in for "test every stranger with the
   redactor"; three places where it did not:
   - *Selectivity (K6).* A case-sensitive alias ("AT") was searched in any case and without word edges, so it matched "at",
     "that", "state": with initials on every person (owner decision 6) nearly everyone passed the cheap check and paid the
     per-person compile J2 had removed (measured, loaded machine: 1000 people 2.4 s, 3000 people 7.2 s per bundle). It is now
     searched as written, and a spelling that starts or ends with an ASCII letter or digit gets an ASCII edge (weaker than the
     redactor's own, so still sound): 0.15 s, 0.23 s and 0.53 s for 1000, 3000 and 10 000 people.
   - *Role words (K7).* Under `strip` a stranger is replaced by a role word made from their relationship, which may name another
     stranger ("Alice's sister-in-law"). The filter did not look inside the relationships of the people it kept, so that name
     went out in clear. It now follows names in the relationships of whoever it has found, until nothing new appears.
   - *What the redactor sees (K8).* The redactor composes (NFC) and strips emails and phone numbers before it matches names. The
     filter looked at the raw text, so decomposed Hangul or accents, or a name that is a word of its own only once an email next
     to it is gone, were ruled out and then replaced by nobody. It now prepares the text the same way.
4. **The permission dialog does not tick what it cannot classify** (`PermissionDialog.svelte`, K2). A scope the catalogue does not
   describe (not loaded) counted as medium and was ticked. Only a scope known to be low or medium starts ticked. The screens that
   open the dialog wait for the catalogue today, so this is the dialog's own guard.
5. **A hex-written IPv4 is that IPv4** (`auth/device.ts`, `coarsenIp`, K3). `::ffff:cb00:714d` is `203.0.113.0/24`, not the
   `0:0:0::/48` the app list calls "This computer".
6. **A new authorization request sweeps the ones that ended an hour ago** (`oauth/store.ts`, `createRequest`, K9). Nothing swept
   `oauth_requests` between registrations and visits to Connected apps, so an app that asks again and again grew the table without end
   (120 a minute per address at most).
7. **Words** (K10): the provenance hint says that a proxy in front of the server shows up as its own network or as "this computer"
   unless `SESHATLAS_TRUST_PROXY` is set. e2e `language-aliases.spec.ts` (zh-CN) expected the pre-ADR-0034 hint wording; the product
   text ("two or three capital letters") is the right one and the spec was updated (K5).

## Not changed, on purpose

- A returning app keeps the powerful permissions it already holds ticked (ADR-0035): unticking would silently narrow its live tokens
  on a routine sign-in. Reviewer agrees (see the review).
- Existing loopback clients registered with a port now accept any port (decision 17); `SESHATLAS_OAUTH_LOOPBACK_ANY_PORT=false` keeps them
  exact. No row is rewritten.
- Port `0` is accepted as an address (a browser cannot connect to it).
- ADR-0035 says a local program that listens on a port of its choosing gets a useful code only if it also holds the PKCE verifier. That
  holds for a program that only listens; a program that opens `/oauth/authorize` itself picks its own challenge. What stops it is the
  consent screen naming the exact address and the loopback warning (nothing new, but the registered port no longer narrows it).
- Cyrillic or Greek look-alikes of a Latin name are other letters and are not matched (homoglyphs are out of reach of a name list).

## Tests

`oauth/review-k.test.ts` (redirect attacks, consent and grant tampering, provenance, mute, request sweep), `llm/review-k.test.ts`
(ß and İ, alias ordering, hostile names, filter versus redactor fuzz under both profiles, K7, K8, an owner export and an MCP bundle,
the purge scrub with capitals), `web/src/lib/mcp/review-k.svelte.test.ts` (K2, provenance as text).
