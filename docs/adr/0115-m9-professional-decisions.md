# ADR-0115: M9 Professional: the decisions where the build departs from, or fills in, SPEC section 13

Status: accepted, 2026-11-18, on the owner's instruction "implement M9 and MU respectively, but in sequence" with the recommended defaults standing (the pattern of decisions 29 and 30). The contract is [docs/handoffs/m9-contracts.md](../handoffs/m9-contracts.md). `SPEC.md`, `README.md` and `schemas/` are NOT touched.

## Decision
1. **PDF is the browser's.** The report is a print view; "Save as PDF" is the browser's. No PDF library, no headless Chromium in the image. SPEC 13 names Chromium and also "browser print CSS as fallback"; the fallback is taken, as OPEN-QUESTIONS M7-8 did for chart images. The e2e proves a PDF with Playwright's `page.pdf()`.
2. **No Handlebars; no user-editable template.** One fixed template with a `template_version`. The person edits only the disclaimers and the practitioner's name. SPEC 13 says "Handlebars template"; a user-supplied template language is an injection surface and a way for the app to write words (P2), so it is not built.
3. **A report is a `reports` row with a frozen JSON snapshot**, not an `attachments` row. SPEC 13 says "Stored as an Attachment with the template version". Attachments are content-addressed image files; the snapshot is structured data that a purge must find by client.
4. **Only `client.contact` is encrypted** (AES-256-GCM, `SESHATLAS_FIELD_KEY`). SPEC 14.4 also lists consent texts. A consent text is the practitioner's policy and holds no personal data; the consent record stores its version and hash, not a copy. Without the key a contact cannot be written (409 `FIELD_KEY_REQUIRED`); it is never silently stored in plain text. The mirror and the backup carry the ciphertext string; the key is in neither.
5. **The consent gate is unchanged.** `mayExport` and `resolveProfile` already refuse a client without `llm_export` and floor the profile at `pseudonymize`. M9 adds the versioned text and the channel to the record, and requires them only when `professional.enabled` is on, so the one-person path does not change.
6. **Reports are left out of the plain-file mirror in M9.** They are regenerable from the reading and the person's text. Revisit if the owner wants them versioned in git.
7. **Retention never deletes.** The monthly job only records `retention.due`.

## Why
Each choice keeps the product rules: nothing draws or writes interpretation text (P1, P2), an agent's text never reaches a report unless the person accepted it (P10), a client's data never reaches a bundle, MCP result or statistic except through the existing consent gate (P7). The tables carry `user_id` from the first migration, so MU needs no data migration for them (multi-user plan 6.3).

## Consequences
- `docs/DEPLOY.md` documents the key. A lost key loses the contacts, not the rest.
- The report cannot be verified byte for byte (the browser makes the PDF); the snapshot is what is fixed.
- Purge of a client deletes its reports (a frozen report holds the name) and rewrites the text of its sessions.
- Open for the owner: OPEN-QUESTIONS M9-1 to M9-8.
