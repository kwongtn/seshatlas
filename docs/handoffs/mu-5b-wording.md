# MU.5b: zh-CN wording for review (Settings > Account, the audit sentences, one error)

Written 2026-11-19 by the MU.5b writer (web). Files: `apps/web/src/lib/i18n/{en,zh-CN}/account.ts` (the new lazy area `account`), additive keys in the `mcp` area (`mcp.audit.*`) and one in `common.ts` (`error.EXPORT_TOO_LARGE`); `zh-TW` is generated. The orchestrator merges this file into `docs/WORDING-REVIEW.md` as the subsection "MU (multi-user): Account section and audit sentences (MU.5b)". Mechanics only (P2). Terms follow the `people` area: 账户 for account, 口令 for passphrase, 用户名 for username, 管理员 and 成员 for the two roles. `{scope}` in the audit sentences is `mine` (an administrator did it to your account), `you` (you did it to your own), `other` (you did it to another account) or `operator` (`seshatctl users` on the server, written with `by: operator`); the sentence is chosen from the side of the person reading.

## Settings > Account

- `account.title` · **English:** Your account · **简体中文:** 你的账户
- `account.lead` · **English:** Take your data with you, or delete this account. Nobody else on this server can see either. · **简体中文:** 把你的数据带走，或者删除这个账户。这台服务器上的其他人都看不到这些。
- `account.export.title` · **English:** Download my data · **简体中文:** 下载我的数据
- `account.export.body` · **English:** Everything this account holds as plain files in one zip: your journal, people and things, settings and audit log, with your photos. It is put together when you ask and is not kept on the server. · **简体中文:** 这个账户里的一切，以普通文件的形式打包成一个 zip：你的日记、人物与事物、设置和审计记录，连同你的照片。它在你点击时才打包，不会保存在服务器上。
- `account.export.size` · **English:** Photos up to 512 MiB fit in one download. If yours take more room than that, the person who runs this server can export your data for you with seshatctl. · **简体中文:** 照片总共不超过 512 MiB 时，可以一次下载。如果超过了，运行这台服务器的人可以用 seshatctl 替你导出。
- `account.export.button` · **English:** Download my data · **简体中文:** 下载我的数据
- `account.delete.title` · **English:** Delete my account · **简体中文:** 删除我的账户
- `account.delete.lead` · **English:** Erases this account and everything it holds on this server, at once. It cannot be undone. · **简体中文:** 立即清除这个账户在这台服务器上的一切，无法撤销。
- `account.delete.open` · **English:** Delete my account · **简体中文:** 删除我的账户
- `account.delete.dialogTitle` · **English:** Delete your account? · **简体中文:** 删除你的账户？
- `account.delete.erases` · **English:** This erases, right now and for good, everything this account holds on this server: · **简体中文:** 这会立刻、永久地清除这个账户在这台服务器上的一切：
- `account.delete.listJournal` · **English:** your readings, people and things, photos, reports, notes, settings and audit log · **简体中文:** 你的占卜记录、人物与事物、照片、报告、笔记、设置和审计记录
- `account.delete.listApps` · **English:** your connected apps and every session on every device · **简体中文:** 你已连接的应用，以及所有设备上的登录
- `account.delete.cannot` · **English:** It cannot be restored. If you want a copy, download your data first. · **简体中文:** 清除后无法恢复。如果想留一份副本，请先下载你的数据。
- `account.delete.staysTitle` · **English:** What stays · **简体中文:** 仍会保留的东西
- `account.delete.stayBackups` · **English:** Backups the server already made keep a copy until newer backups replace them (the last 7 are kept by default). · **简体中文:** 服务器已经做好的备份会保留一份副本，直到更新的备份把它替换掉（默认保留最近 7 份）。
- `account.delete.stayOperator` · **English:** The person who runs this server may still have copies outside the app. · **简体中文:** 运行这台服务器的人，在应用之外可能仍有副本。
- `account.delete.stayShared` · **English:** A photo file that another account on this server also holds stays there, for that account. · **简体中文:** 如果同一份照片文件也被这台服务器上的另一个账户持有，它会留在原处，归那个账户所有。
- `account.delete.lastAdmin` · **English:** The last administrator cannot delete their own account. Make someone else an administrator first. · **简体中文:** 最后一位管理员不能删除自己的账户。请先让另一个人成为管理员。
- `account.delete.type` · **English:** Type your username {username} to confirm · **简体中文:** 输入你的用户名 {username} 来确认
- `account.delete.passphrase` · **English:** Your passphrase · **简体中文:** 你的口令
- `account.delete.mismatch` · **English:** The username you typed does not match this account. · **简体中文:** 你输入的用户名与这个账户不符。
- `account.delete.confirm` · **English:** Delete my account · **简体中文:** 删除我的账户
- `account.delete.done` · **English:** Your account was deleted from this server. · **简体中文:** 你的账户已从这台服务器删除。

## The audit screen (area `mcp`)

The filter list and the sentences. A sentence names no person: the audit holds ids and counts only.

### Filter labels (`mcp.audit.action`)

- `account.created` · **English:** Account created · **简体中文:** 账户已创建
- `account.reset` · **English:** Passphrase reset · **简体中文:** 口令已重置
- `account.reset_issued` · **English:** Reset link issued · **简体中文:** 已发出重置链接
- `account.role_changed` · **English:** Role changed · **简体中文:** 角色已更改
- `account.disabled` · **English:** Account disabled · **简体中文:** 账户已停用
- `account.enabled` · **English:** Account enabled · **简体中文:** 账户已启用
- `account.purged` · **English:** Account removed · **简体中文:** 账户已移除
- `account.export` · **English:** Data downloaded · **简体中文:** 数据已下载
- `invite.created` · **English:** Invitation created · **简体中文:** 已创建邀请
- `invite.revoked` · **English:** Invitation withdrawn · **简体中文:** 邀请已撤回
- `invite.accepted` · **English:** Invitation accepted · **简体中文:** 邀请已接受
- `consent_text.create` · **English:** Consent text saved · **简体中文:** 已保存同意书文本
- `report.create` · **English:** Report made · **简体中文:** 已生成报告
- `report.delete` · **English:** Report deleted · **简体中文:** 报告已删除
- `retention.due` · **English:** Retention check · **简体中文:** 保留期检查
- `retention.failed` · **English:** Retention check failed · **简体中文:** 保留期检查失败

### Sentences (`mcp.audit.sentence`)

- `account.created` · **English:** Your account was created from an invitation. · **简体中文:** 你的账户是通过邀请创建的。
- `account.reset` · **English:** An administrator reset your passphrase with a link. Every session and connected app was signed out. · **简体中文:** 管理员用一个链接重置了你的口令。所有设备上的登录和已连接的应用都已登出。
- `account.reset_issued` · **English:** {scope, select, mine {An administrator issued a link to reset your passphrase.} other {You issued a link to reset someone’s passphrase.}} · **简体中文:** {scope, select, mine {管理员发出了一个用来重置你口令的链接。} other {你发出了一个用来重置他人口令的链接。}}
- `account.reset_dismissed` · **English:** You dismissed the notice about the reset. · **简体中文:** 你关掉了关于重置的提示。
- `account.role_changed` · **English:** {scope, select, mine {An administrator changed your role from {fromWord} to {toWord}.} you {You changed your own role from {fromWord} to {toWord}.} other {You changed the role of an account from {fromWord} to {toWord}.}} · **简体中文:** {scope, select, mine {管理员把你的角色从{fromWord}改成了{toWord}。} you {你把自己的角色从{fromWord}改成了{toWord}。} other {你把一个账户的角色从{fromWord}改成了{toWord}。}}
- `account.disabled` · **English:** {scope, select, mine {An administrator disabled your account. You were signed out everywhere and your connected apps were stopped.} you {You disabled your own account.} other {You disabled an account. It was signed out everywhere and its connected apps were stopped.}} · **简体中文:** {scope, select, mine {管理员停用了你的账户。你在所有设备上已被登出，已连接的应用也已停止。} you {你停用了自己的账户。} other {你停用了一个账户。它在所有设备上已被登出，已连接的应用也已停止。}}
- `account.enabled` · **English:** {scope, select, mine {An administrator enabled your account again.} you {You enabled your own account again.} other {You enabled an account again.}} · **简体中文:** {scope, select, mine {管理员重新启用了你的账户。} you {你重新启用了自己的账户。} other {你重新启用了一个账户。}}
- `account.purged` · **English:** You removed an account and everything it held. · **简体中文:** 你移除了一个账户及其中的一切。
- `account.export` · **English:** You downloaded your data. · **简体中文:** 你下载了自己的数据。
- `invite.created` · **English:** You created an invitation with the role {roleWord}. · **简体中文:** 你创建了一个角色为{roleWord}的邀请。
- `invite.revoked` · **English:** You withdrew an invitation. · **简体中文:** 你撤回了一个邀请。
- `invite.accepted` · **English:** Someone accepted an invitation you made. A new account exists. · **简体中文:** 有人接受了你发出的邀请，新账户已建立。
- `consent_text.create` · **English:** You saved version {version} of your consent text. · **简体中文:** 你保存了同意书文本的第 {version} 版。
- `report.create` · **English:** You made a report of a session. · **简体中文:** 你为一次咨询生成了一份报告。
- `report.delete` · **English:** You deleted a report. · **简体中文:** 你删除了一份报告。
- `retention.due` · **English:** {due} Nothing was deleted: removing a client stays your decision. · **简体中文:** {due}没有删除任何东西：是否移除客户仍由你决定。
- `retention.failed` · **English:** The monthly retention check could not run. · **简体中文:** 每月一次的保留期检查未能运行。

### The operator's lines and the storage limit (added with `seshatctl users` and `quota_bytes`)

- `account.quota_changed` (filter) · **English:** Storage limit changed · **简体中文:** 存储上限已更改
- `account.quota_changed` · **English:** {scope, select, mine {An administrator changed how much room your photos may take.} other {You changed how much room an account’s photos may take.}} · **简体中文:** {scope, select, mine {管理员更改了你的照片可占用的空间。} other {你更改了一个账户的照片可占用的空间。}}
- `account.reset` (operator) · **English:** The person who runs this server set a new passphrase for you. Every session and connected app was signed out. · **简体中文:** 运行此服务器的人为你设置了新口令。所有设备上的登录和已连接的应用都已登出。
- `account.disabled` (operator) · **English:** The person who runs this server disabled your account. You were signed out everywhere and your connected apps were stopped. · **简体中文:** 运行此服务器的人停用了你的账户。你在所有设备上已被登出，已连接的应用也已停止。
- `account.enabled` (operator) · **English:** The person who runs this server enabled your account again. · **简体中文:** 运行此服务器的人重新启用了你的账户。
- `account.role_changed` (operator) · **English:** The person who runs this server changed your role from {fromWord} to {toWord}. · **简体中文:** 运行此服务器的人把你的角色从{fromWord}改成了{toWord}。
- The two error sentences `error.QUOTA_EXCEEDED` and `error.DISK_LOW` were already in the web table (MU.1b); the status file lists them for the owner.

### Helper pieces

- `mcp.audit.role` · **English:** {role, select, admin {administrator} member {member} other {{role}}} · **简体中文:** {role, select, admin {管理员} member {成员} other {{role}}}
- `mcp.audit.due` · **English:** {count, plural, one {# client is} other {# clients are}} past the retention period you set. · **简体中文:** {count, plural, other {有 # 位客户已超过你设定的保留期。}}
- `mcp.audit.target (user)` · **English:** Account · **简体中文:** 账户
- `mcp.audit.target (invite)` · **English:** Invitation · **简体中文:** 邀请
- `mcp.audit.target (report)` · **English:** Report · **简体中文:** 报告
- `mcp.audit.target (consent_text)` · **English:** Consent text · **简体中文:** 同意书文本

## One error

- `error.EXPORT_TOO_LARGE` · **English:** Your photos take too much room for one download. Ask the person who runs this server to export your data with seshatctl. · **简体中文:** 你的照片占用的空间太大，无法一次下载。请让运行这台服务器的人用 seshatctl 替你导出数据。 (core code of MU.5a; its text was missing in the web table, so it is added here)

## Questions for the owner

- 账户 (here and in `people`) or 账号 (the `mcp` area's older wording)? This file uses 账户.
- "咨询" for a session (as the existing professional area says) in `report.create`.
- The deletion dialog says backups keep "the last 7 by default". It is true only while `backup_keep` is unchanged; the sentence does not know the instance's real number.
