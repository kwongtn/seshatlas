# MU.3: zh-CN wording for review (a page for administrators, opened by a member)

Written 2026-11-19 by the MU.3 writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/settings.ts` (the eager catalog; no new area), generated `zh-TW/settings.ts`. The orchestrator merges this file into `docs/WORDING-REVIEW.md` next to the MU.1b subsection. Mechanics only (P2). Terms follow MU.1b: 管理员 for administrator, 运行这台服务器的人 is shortened here to 运行此服务器的人 (the sentence is already addressed to the member).

Shown by `ErrorState` when a request answers `ADMIN_ONLY` (a member who opens a page of the administrator directly), as a quiet empty state with a lock icon, not as a red error, with no error code and no Retry button.

- `settings.adminOnly.title` · **English:** Only an administrator can do this · **简体中文:** 只有管理员可以这样做
- `settings.adminOnly.body` · **English:** This is for the person who runs this server. Your own diary and settings are not affected. · **简体中文:** 这是给运行此服务器的人用的。你自己的日记和设置不受影响。

zh-TW is generated: 只有管理員可以這樣做 / 這是給執行此伺服器的人用的。你自己的日記和設定不受影響。 (the converter writes 執行 for 运行; the owner may prefer 運行.)

What a member does not see, and so has no text for: the Backups and "Nightly backup and mirror" sections, the Plain-file mirror section, their entries in the Settings index, and the "Import a pack" section of the Packs page. Nothing says they are missing; the server refuses them with `ADMIN_ONLY` in any case.
