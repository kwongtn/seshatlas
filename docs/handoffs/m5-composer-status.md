# M5 stream X: prompt composer (status)

Done 2026-11-05. Design and decisions: [ADR-0041](../adr/0041-prompt-composer.md).

- **Core** (`packages/core/src/prompts/`): `renderTemplate`/`composePrompt` report the variables used; `personal.ts` (schemas for the personal
  pack), `draft.ts` (`TemplateDraft`, limits), `default.ts` (`defaultTemplateFor`). `BundleOptions.template_draft`; `BundleRender.variables`.
- **Server**: table `user_prompts` (migration 0008); `packs/personal-prompts.ts` (`personalPack`, 7 routes under `/api/prompts/personal`);
  catalog and bundle read the pack; mirror `settings.yaml: personal_prompts`; method-aware default template in `llm/bundle.ts`.
- **Pack**: `default-prompts` gained `persona.reflective-guide`, `output.cast-sections-and-trailer`, `guardrail.no-invented-casts` and
  `tpl.standard-{lenormand,runes,playing-cards,oracle,iching}` through the generator (nothing existing changed).
- **Web**: `apps/web/src/lib/llm/composer/` (`Composer`, `BlockPool`, `BlockEditor`, `order.ts`), used by the export page; strings in
  `i18n/{en,zh-CN}/llm.ts` (`composer.*`); icons `up`, `down`, `grip`.
- **Tests**: core (`prompts/personal.test.ts`), server (`packs/personal-prompts.test.ts`, `llm/default-template.test.ts`, mirror round trip),
  web (`order.test.ts`, `export/composer.test.ts`, axe in en and zh-CN), e2e `m5-composer.spec.ts`.
- **Deferred**: reorder by touch drag; a trash view for deleted blocks and templates (undo toast only); per-block `methods` editing;
  `{{ziwei.*}}` values (M6); showing "edited" next to `template_id@version` in the export history.
