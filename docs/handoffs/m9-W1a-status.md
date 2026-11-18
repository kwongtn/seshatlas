# M9 slice W1a status: client fields, consent flow, clients list (web)

Done 2026-11-19. Slice W1a of `docs/handoffs/m9-contracts.md` section 10 (the client and consent half of W1; sessions are W1b). Consumes B1 as committed (`docs/handoffs/m9-B1-status.md`). `SPEC.md`, `README.md`, `schemas/`, `docs/AGENT-RULES.md`, `docs/OPEN-QUESTIONS.md`, `apps/server` and `packages/*` are untouched. Commit scope `feat(web): M9 client fields, consent flow and clients list (W1a)`.

## What exists
- **Client fields** (`entities/ClientFields.svelte`, used by `EntityForm.svelte`): contact (textarea, 500), preferred language (BCP 47, checked with core `Locale`), intake notes (5000), referral source (200), review after (months, 1 to 240, empty = never; the hint says the list only shows who is due and nothing is deleted). Shown in the form's own card ("Client details") only while `settings.professional.enabled` and `is_client` are both on. A one-person diary sees nothing new.
- **Wire rules** (`entity.ts`, `clientWrite`): only the `client` keys that differ from the stored ones are sent; an emptied box is `null`; `contact` is never sent while `contact_locked` is true (shown as "Locked: this server has no usable SESHATLAS_FIELD_KEY" plus help that names docs/DEPLOY.md, no input). It is a separate diff, not `changedFields`. Client-side checks mirror the server (lengths, `Locale`, 1 to 240).
- **"This is a client" off**: when the stored `client` is non-null the PATCH carries `client: null` with `is_client: false` (also for an all-null `client`, which B1 still refuses to drop silently). If anything is held (a locked contact counts) a confirm dialog lists exactly what goes (contact, preferred language, intake notes, referral source, retention policy) and says it cannot be undone; focus starts on "Go back" and returns to the switch. Works with Professional off too (the data exists, the fields are hidden).
- **Read only** (`entities/ClientFacts.svelte`, in `EntityDetail.svelte` after About): the details as written (line breaks kept), a locked contact as "Locked". Professional off and a client: one quiet line linking to `/settings#professional` and nothing of the details (the form shows the same line under the switch).
- **Consent flow** (`ExportsCard.svelte`, additive): only for a client with Professional on. The agreement gains the consent text version (select, newest first, the latest preselected, the chosen body in a "Read this version" disclosure) and the channel (required choice: in person, online, email, on paper, other); both are sent only with `llm_export: true`. No text written yet: a message with a link to `/settings/consent-texts` and Record disabled (a refusal is still recordable). Texts that fail to load: an alert with "Try again", Record disabled. `text_changed`: a notice "The consent text changed since {name} accepted version {from} (now version {to})" with "Record consent again", which opens Change on the latest version, agreeing. History rows show "Consent text version N · <8 hex of the hash> · channel". Everything else is as it was, Professional off included.
- **Clients list** (`routes/clients/`): `GET /api/entities?is_client=true`, rows with the name (link), the consent badge and, for clients who agreed, a "Consent text changed" badge plus "Accepted version 2; the latest is version 4." (asked per client with `GET /api/entities/:id?limit=1`, four at a time, quietly skipped on failure). Empty state with "New client"; Professional off: a note with a link to Settings and no list. "New client" is `/entities/new?client=1`, which `EntityForm` reads (create only) to start with the flag on. The entities page shows a "Clients" button while Professional is on. No nav item.
- **i18n**: area `professional` (`i18n/en/professional.ts`, `zh-CN/professional.ts`, generated `zh-TW/professional.ts`), registered in `catalogs.ts` the way `rectifyStart` is (type import, `MessageKey`, `LAZY_AREAS`, glob exclusion, `LAZY_ZH_TW`). Keys: `professional.client.*`, `professional.consent.*`, `professional.clients.*`. zh-CN wording is in `docs/WORDING-REVIEW.md`, "M9 (Professional): clients and consent".

## Files
Created: `apps/web/src/lib/entities/{ClientFields,ClientFacts}.svelte`, tests `ClientFacts.svelte.test.ts`, `EntityForm.client.svelte.test.ts`, `ExportsCard.consent.svelte.test.ts`; `apps/web/src/routes/clients/{+page.svelte,+page.ts,clients.test.ts}`; `apps/web/src/lib/i18n/{en,zh-CN,zh-TW}/professional.ts`, `i18n/professional-area.test.ts`; this file.
Edited: `entities/{EntityForm,EntityDetail,ExportsCard}.svelte`, `entities/entity.ts` (+ `entity.test.ts`), `i18n/catalogs.ts` (five additive lines), `docs/WORDING-REVIEW.md` (appended section).
**Outside the listed paths (one line or small each):** `routes/entities/+layout.ts` (`loadArea('professional')`, so the strings are there without a flash of keys), `routes/entities/+page.svelte` (the Clients button) and `routes/entities/entities.test.ts` (one test for it).

## Deviations
- **`FIELD_KEY_REQUIRED` copy.** The brief quoted "Everything else is saved." B1's `nextClient` throws before the transaction, so the whole PATCH or POST is refused and nothing is saved. The message at the contact field says so: "To save a contact, the server needs SESHATLAS_FIELD_KEY (see "Client contacts and the field key" in docs/DEPLOY.md). Nothing was saved. Empty this box to save the rest." The form stays open with focus on the field.
- `EntityView.client` is still `ClientView.partial().nullable().optional()` in core (not mine to tighten); the web reads every key with `?? null`.
- The dialog list also names the preferred language (a `client: null` removes it too), which the brief's four items omit.

## What e2e should drive
1. Professional off (default): a client's person page and edit form show only the quiet line "Client details are hidden while Professional is off." and no field; `/clients` shows "Professional is off"; the consent form has no version or channel.
2. Turn Professional on, write a consent text (W2), then Clients > New client (opens `/entities/new?client=1`, flag on): fill contact, language, notes, referral, months, Save. The person page shows "Client details".
3. Edit a client, change one field: the PATCH carries only that key. (With no `SESHATLAS_FIELD_KEY` on the e2e server, typing a contact gives the field message and focus on it; nothing is saved.)
4. Record consent: Change, version select (latest chosen), pick a channel, Record consent; History shows "Consent text version N · hash8 · channel". Without a channel: "Choose how the consent was given."
5. Write a newer consent text, reopen the client: the notice "The consent text changed since ... accepted version N (now version M)"; "Record consent again" opens Change on the latest version. `/clients` shows the "Consent text changed" badge on that row.
6. "This is a client" off with details: the dialog lists what goes; confirm sends `is_client: false, client: null`; the person page no longer shows client details.
7. axe in en and zh-CN at 390px on `/clients`, the edit form with client fields, and the open consent form.
Selectors: card `Client details` (region), switch `This is a client`, buttons `Record consent again`, `Remove the details and save`, `Go back`, select `Consent text version`, select `How it was given`, link `New client`, `Clients`.

## Risks
- The consent texts list is fetched once per client page while Professional is on (one cheap request). The clients list asks per client who agreed (up to the page size, four at a time).
- `/settings#professional` and `/settings/consent-texts` are W2's section id and route (both exist now). If W2 renames either, two links break.
- The link to `/clients` is on the people page only; there is no nav item (brief).
- W3 adds its retention banner at the top of `/clients`: the page has no slot yet, put it above the list inside the `Page`.
- Contacts stay plain in the browser while the form is open (the server decrypts for the owner), as designed (D4).

## Checked
Focused vitest `apps/web/src/lib/entities`, `routes/entities`, `routes/clients`, `lib/i18n` green; Biome on the owned paths; `i18n:zh-tw --check`; web typecheck clean for these files. See the report for `corepack pnpm check`.
