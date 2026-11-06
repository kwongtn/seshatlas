# ADR-0041: Prompt composer and the personal prompt pack (M5 stream X)

Status: accepted, 2026-11-05. Implements SPEC §10.3 (composer), §6.7 (prompt packs), §10.1 to §10.2 (bundle, templates) and §10.5 (redaction of
variables). Extends, does not fork, what M2 built: `composePrompt` and the variable engine (`packages/core/src/prompts/`), the
`default-prompts` pack, `GET /api/prompts`, `renderBundle`. Nothing here writes interpretation text: blocks are instructions the person
chooses or writes, and the app only assembles them (P1, P2).

## What was already there

The restricted `{{…}}` engine (`renderTemplate`: own data properties only, no helpers, no prototype lookups, unknown names render
`⟨missing: name⟩`), ordering by category or `order_mode: manual`, toggles bound to context blocks, and `prompt_ref` (`template_id`,
`template_version`, the blocks that ran) on every export record and interpretation. Variables already pass through the bundle's redactor
(`templateValues` in `bundle/render.ts`: `{{querent.name}}` and `{{entity "…".summary}}` are pseudonyms under `pseudonymize`, removed under
`strip`, and the consent gate refuses the whole bundle first). Tests: `bundle/render.test.ts`, and now `packs/personal-prompts.test.ts`
end to end. The M2 screen only picked a template and toggles.

## Decisions

1. **Personal pack `user-prompts`.** One JSON document per user in a new table `user_prompts` (migration 0008, additive), shaped like
   the personal deck overlay (`pack_overlays`). `personalPack()` presents it as a prompts pack (`user-prompts@1.0.0`, `source: user`) next to
   the installed ones, in `GET /api/prompts` and in `promptFor`, so the catalog, the bundle and the MCP `get_context_bundle` need no other
   change. It is created on first save (nothing is stored until then). Built-in blocks and templates are read-only; "duplicate" copies the text.
2. **Opaque ids.** Blocks are `<category>.my-<8 hex>`, templates `tpl.my-<8 hex>`, never derived from what the person typed, because
   routes and audit events must not carry names or text. Audit events hold the kind of action and counts only.
3. **Versions.** A template row is one version. "Save as template" creates version 1; "Save as new version" adds `max + 1` and keeps the
   earlier rows, so an export or interpretation that names `template_id@version` still resolves. Blocks carry no version: editing a block
   changes every template that uses it from then on (the bundle hash in `prompt_ref` identifies what a given export said). Deleting a
   block or a template is a soft delete (`deleted_at`, undo toast); a trashed block in a template shows as `⟨missing block: id⟩`.
4. **Unsaved edits are previewed and exported.** `BundleOptions.template_draft` (`blocks`, `order_mode`, `variables`) replaces those parts of
   the chosen template for one request; `prompt_ref.blocks` records what ran, and `template_id@version` names the template it started from.
   MCP does not accept it.
5. **Variables.** Template-level `variables` (plain names such as `tone`) fill names the system does not define; system names win. The
   response carries `variables: [{ name, missing }]` (the expressions the rendered blocks used), the screen lists them with "N unknown
   variables" and a value field for a plain unknown name. `{{ziwei.*}}` stays unknown until M6.
6. **Mirror.** The document is exported in `settings.yaml` as `personal_prompts` (only when it exists) and imported back; the round-trip test
   compares the raw rows.
7. **Accessibility (WCAG 2.2).** Add, move up, move down and remove are buttons with names that include the block's title; drag and drop is
   a shortcut only (2.5.7). Moves and removals are announced in a polite live region and focus stays on a working control. In `category`
   mode a block moves among its own category, which is what the renderer does anyway; `manual` places anything anywhere.
8. **Method-aware starting template.** `defaultTemplateFor(method)` (core): tarot keeps `tpl.standard-tarot`; Lenormand, runes, playing
   cards, oracle and I Ching have `tpl.standard-<method>` in `default-prompts` (generator `scripts/generate-packs/prompts.ts`: a
   method-neutral persona, the method's `method.*-core` block, the context blocks, an output format and guardrails; the I Ching one has
   cast-specific output and guardrail blocks). Settings' `bundle_defaults.template_id` and an explicit `template_id` still win. The
   export screen and `get_context_bundle` use it. Existing blocks and templates are byte-identical.

## Limits and risks

- HTML5 drag and drop does not work on touch screens; the buttons do.
- A block is shared by all template versions that name it (decision 3).
- The personal pack is one document (1 MB, 300 blocks, 300 template rows, 100 blocks per template): each
  write rereads the document and stores the change in one synchronous step, so two tabs do not lose each other's changes.
- `prompt_ref.template_id@version` for an edited, unsaved draft names the base template (decision 4).
