# MU.1b: zh-CN wording for review (username login, session user, account error codes)

Written 2026-11-19 by the MU.1b writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/shell.ts` and `common.ts` (the eager catalogs; no new area), generated `zh-TW/shell.ts` and `zh-TW/common.ts`. The orchestrator merges this file into `docs/WORDING-REVIEW.md` as the subsection "MU (multi-user): login, profile and account errors (MU.1b)". Mechanics only (P2). Terms follow what the catalogs already use: 口令 for passphrase, 账户 for account, 运行这台服务器的人 for the person who runs the server (the MCP lock text says 运维人员; this is the plainer form for a member who has never heard of an operator).

## Login (shown only when two or more accounts can log in)

- `login.username` · **English:** Username · **简体中文:** 用户名
- `login.leadUsername` · **English:** Enter your username and passphrase to open your diary. · **简体中文:** 输入用户名和口令，打开你的日记。
- `login.failedUsername` · **English:** That username or passphrase did not work. · **简体中文:** 用户名或口令不正确。 (Deviation from the brief, which said to reuse `login.failed`: with a username field "That passphrase did not work." would tell the person the username was right. One text for both, never which. The one-person screen keeps `login.failed`.)

## Profile (read only, only when the server sent a username)

- `settings.profile.username` · **English:** Username · **简体中文:** 用户名
- `settings.profile.usernameNote` · **English:** You sign in with this username. Ask the person who runs this server to change it. · **简体中文:** 你用这个用户名登录。如需更改，请联系运行这台服务器的人。

## Error texts (`error.<CODE>`)

- `ADMIN_ONLY` · **English:** Only an administrator can do this. · **简体中文:** 只有管理员可以这样做。
- `LAST_ADMIN` · **English:** There must always be one active administrator. Make someone else an administrator first. · **简体中文:** 必须始终保留一位在用的管理员。请先让另一个人成为管理员。
- `USERNAME_INVALID` · **English:** A username has 3 to 32 characters: a to z, 0 to 9, dot, dash and underscore. · **简体中文:** 用户名为 3 到 32 个字符，可以用 a 到 z、0 到 9、点、短横线和下划线。
- `USERNAME_TAKEN` · **English:** Another account already uses this username. Choose a different one. · **简体中文:** 已有另一个账户使用这个用户名，请换一个。
- `INVITE_INVALID` · **English:** This invitation link is not valid. It may have been used, may have expired, or may have been withdrawn. Ask for a new one. · **简体中文:** 这个邀请链接无效。它可能已被使用、已过期，或已被撤回。请再要一个新的。 (One text for every failure; it never says which.)
- `MAX_USERS_REACHED` · **English:** This server already has as many people as it is set up for. The person who runs it can raise the limit. · **简体中文:** 这台服务器上的人数已达到设置的上限。运行服务器的人可以提高这个上限。
- `STEP_UP_REQUIRED` · **English:** Enter your passphrase again to confirm this change. · **简体中文:** 请再输入一次你的口令，以确认这项更改。
- `APP_FOREIGN_USER` · **English:** This app was added by another account on this server. Add the app again from your own account. · **简体中文:** 这个应用是由这台服务器上的另一个账户添加的。请在你自己的账户里重新添加。
- `QUOTA_EXCEEDED` · **English:** Your attachment storage is full. Delete some attachments, or ask the person who runs this server for more room. · **简体中文:** 你的附件存储空间已满。请删除一些附件，或请运行这台服务器的人提供更多空间。
- `DISK_LOW` · **English:** The server is almost out of disk space, so it is not taking uploads for now. The person who runs it needs to free some space. · **简体中文:** 服务器的磁盘空间快满了，暂时不接受上传。运行服务器的人需要先腾出一些空间。

Codes that fell to the generic "That did not work" before and now have a text:

- `NOT_IMPLEMENTED` · **English:** This is not available yet. · **简体中文:** 这项功能暂时还不可用。
- `NOT_A_CLIENT` · **English:** This is only for people marked as clients. · **简体中文:** 这项操作仅限已标为客户的人。
- `METHOD_NOT_ALLOWED` · **English:** This is not allowed here. Reload the page and try again. · **简体中文:** 这里不允许这样操作。请重新加载页面后再试。
- `BAD_REQUEST` · **English:** The server could not read that request. Reload the page and try again. · **简体中文:** 服务器无法读懂这个请求。请重新加载页面后再试。
- `SETUP_REQUIRED` · **English:** Seshatlas is not set up yet. Reload the page to set it up. · **简体中文:** Seshatlas 还没有设置。请重新加载页面来完成设置。

## zh-TW (machine converted from zh-CN, not reviewed by a native reader)

Things to look at: the converter writes 賬戶 where Taiwan writes 帳戶 (the same as in the existing `rectify.run.fail.busyConcurrent`), 下劃線 where Taiwan writes 底線 (`error.USERNAME_INVALID`), 這臺伺服器 (accepted, 這台 is the usual spelling), 使用者名稱 for the username (the usual Taiwan form) and 開啟你的日記 for 打开你的日记. No override was added, to keep the converter table unchanged.
