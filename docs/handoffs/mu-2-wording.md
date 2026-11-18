# MU.2: zh-CN wording for review (People, invitations, reset links)

Written 2026-11-19 by the MU.2 writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/people.ts` (the lazy area `people`), generated `zh-TW/people.ts`. The orchestrator merges this file into `docs/WORDING-REVIEW.md` as the subsection "MU (multi-user): People, invitations and reset links (MU.2)". Mechanics only (P2). Terms follow MU.1b: 口令 for passphrase, 账户 for account, 运行这台服务器的人 for the person who runs the server, 管理员 for administrator; 成员 for member. The sentence `people.honest` is the owner's own wording of the limit (the operator can read the files; a reset lets an administrator take over an account) in the brief; it appears in the invitation dialog, in the reset confirmation, on the People screen and on the invitation page.

Two texts the owner may want to look at first: `people.invalid.title` is the only thing a bad link ever says (one sentence for unknown, used, expired and withdrawn alike), and `people.reset.body` is the confirmation an administrator reads before a reset link exists.

## The honest sentence

- `people.honest` · **English:** The person who runs this server can technically read the files. In the app, nobody but you can read your journal. Resetting a passphrase lets an administrator take over an account; the member is told and every session and connected app is signed out. · **简体中文:** 运行这台服务器的人在技术上可以读取文件。在应用里，除了你自己，没有人能读你的日记。重置口令会让管理员能接管一个账户；成员会收到通知，所有设备上的登录和已连接的应用都会被登出。

## Settings entry

- `people.settings.title` · **English:** People · **简体中文:** 成员
- `people.settings.lead` · **English:** Invite someone, switch an account off, or hand over a link to set a new passphrase. You see who has an account and how much space it uses, never what anyone writes. · **简体中文:** 邀请别人加入、停用某个账户，或交出一个用来设置新口令的链接。你能看到谁有账户、占用多少空间，永远看不到任何人写了什么。
- `people.settings.open` · **English:** Open People · **简体中文:** 打开成员页面

## The People screen

- `people.title` · **English:** People · **简体中文:** 成员
- `people.lead` · **English:** The accounts on this server. Every journal is private to its owner, administrators included. · **简体中文:** 这台服务器上的账户。每个人的日记都只属于自己，管理员也不例外。
- `people.loadFailed` · **English:** The list of people could not be loaded. · **简体中文:** 无法载入成员列表。
- `people.limit` · **English:** Accounts and open invitations: {count} of {max}. · **简体中文:** 账户与未使用的邀请：{max} 个名额中已用 {count} 个。
- `people.full` · **English:** There is no room for another person: accounts and open invitations together are at the limit of {max}. The person who runs the server sets it (SESHATLAS_MAX_USERS). · **简体中文:** 已经没有名额了：账户与未使用的邀请加起来已达上限 {max}。上限由运行服务器的人设置（SESHATLAS_MAX_USERS）。
- `people.you` · **English:** You · **简体中文:** 你
- `people.role.admin` · **English:** Administrator · **简体中文:** 管理员
- `people.role.member` · **English:** Member · **简体中文:** 成员
- `people.status.active` · **English:** Active · **简体中文:** 正常
- `people.status.disabled` · **English:** Disabled · **简体中文:** 已停用
- `people.row.lastLogin` · **English:** Last signed in · **简体中文:** 上次登录
- `people.row.never` · **English:** Never · **简体中文:** 从未
- `people.row.sessions` · **English:** Signed in on · **简体中文:** 登录于
- `people.row.devices` · **English:** {count, plural, one {# device} other {# devices}} · **简体中文:** {count, plural, other {# 台设备}}
- `people.row.attachments` · **English:** Attachments · **简体中文:** 附件
- `people.row.quota` · **English:** Space limit · **简体中文:** 空间上限
- `people.row.noLimit` · **English:** No limit · **简体中文:** 不限
- `people.row.username` · **English:** Username · **简体中文:** 用户名
- `people.act.disable` · **English:** Disable · **简体中文:** 停用
- `people.act.enable` · **English:** Enable · **简体中文:** 启用
- `people.act.role` · **English:** Change role · **简体中文:** 更改角色
- `people.act.reset` · **English:** Reset link · **简体中文:** 重置链接
- `people.act.remove` · **English:** Remove · **简体中文:** 移除
- `people.act.named` · **English:** {action}: {name} · **简体中文:** {action}：{name}

## Invitations

- `people.invite.open` · **English:** Invite someone · **简体中文:** 邀请别人
- `people.invite.title` · **English:** Invite someone · **简体中文:** 邀请别人
- `people.invite.lead` · **English:** You get a link that works once and for 72 hours. Send it to the person yourself; they choose their own username and passphrase. · **简体中文:** 你会得到一个只能使用一次、72 小时内有效的链接。请你自己把它发给对方；用户名和口令由对方自己选。
- `people.invite.role` · **English:** Role · **简体中文:** 角色
- `people.invite.member` · **English:** Member · **简体中文:** 成员
- `people.invite.admin` · **English:** Administrator · **简体中文:** 管理员
- `people.invite.roleHintMember` · **English:** A member has a private journal of their own and nothing else. · **简体中文:** 成员只有一本属于自己的私人日记，没有别的权限。
- `people.invite.roleHintAdmin` · **English:** An administrator can invite and disable people and change this server’s settings. They still cannot read anyone’s journal in the app. · **简体中文:** 管理员可以邀请和停用别人，也可以更改这台服务器的设置。但在应用里仍然不能读任何人的日记。
- `people.invite.passphrase` · **English:** Your passphrase · **简体中文:** 你的口令
- `people.invite.passphraseHint` · **English:** Needed to invite an administrator. · **简体中文:** 邀请管理员时需要再输入一次。
- `people.invite.create` · **English:** Create the link · **简体中文:** 生成链接
- `people.invite.linkLabel` · **English:** Invitation link · **简体中文:** 邀请链接
- `people.invite.expires` · **English:** Works once, until {when}. · **简体中文:** 只能使用一次，有效期至 {when}。
- `people.invite.shownOnce` · **English:** This link is shown only now. Copy it and send it to the person; it cannot be shown again. Until it is used you can withdraw it from the list of open invitations. · **简体中文:** 这个链接只在此刻显示。请复制并发给对方，之后无法再次显示。链接被使用之前，你可以在“未使用的邀请”里把它撤回。
- `people.invite.tooMany` · **English:** Ten invitations are already open. Withdraw one first. · **简体中文:** 已经有十个邀请尚未使用。请先撤回一个。
- `people.invites.title` · **English:** Open invitations · **简体中文:** 未使用的邀请
- `people.invites.empty` · **English:** No invitation is open. · **简体中文:** 没有未使用的邀请。
- `people.invites.line` · **English:** {role} · expires {when} · **简体中文:** {role} · {when} 到期
- `people.invites.revoke` · **English:** Withdraw · **简体中文:** 撤回
- `people.invites.revokeNamed` · **English:** Withdraw the invitation for a {role} that expires {when} · **简体中文:** 撤回给{role}的邀请（{when} 到期）

## Confirmations (each says exactly what happens)

- `people.disable.title` · **English:** Disable {name}? · **简体中文:** 停用 {name}？
- `people.disable.body` · **English:** {name} is signed out on every device right now, and their connected apps stop working. Their journal and files stay exactly as they are. Nobody can sign in to this account until you enable it again. · **简体中文:** {name} 会立刻在所有设备上被登出，已连接的应用也会停止工作。日记和文件保持原样。在你重新启用之前，没有人能登录这个账户。
- `people.disable.confirm` · **English:** Disable the account · **简体中文:** 停用账户
- `people.enable.title` · **English:** Enable {name}? · **简体中文:** 启用 {name}？
- `people.enable.body` · **English:** {name} can sign in again with their own passphrase. Devices that were signed out stay signed out, and apps that were connected must be connected again. · **简体中文:** {name} 可以用自己的口令重新登录。之前被登出的设备仍然是登出状态，已连接的应用需要重新连接。
- `people.enable.confirm` · **English:** Enable the account · **简体中文:** 启用账户
- `people.role.title` · **English:** Change the role of {name}? · **简体中文:** 更改 {name} 的角色？
- `people.role.toAdmin` · **English:** {name} becomes an administrator: they can invite and disable people and change this server’s settings. They still cannot read anyone’s journal in the app. · **简体中文:** {name} 会成为管理员：可以邀请和停用别人，也可以更改这台服务器的设置。但在应用里仍然不能读任何人的日记。
- `people.role.toMember` · **English:** {name} becomes a member: they lose the People screen and this server’s settings. Their journal is untouched. · **简体中文:** {name} 会成为成员：不再能使用成员页面和服务器设置。日记不受影响。
- `people.role.passphrase` · **English:** Your passphrase · **简体中文:** 你的口令
- `people.role.passphraseHint` · **English:** Enter it again to confirm the change. · **简体中文:** 请再输入一次口令来确认更改。
- `people.role.confirm` · **English:** Change the role · **简体中文:** 更改角色
- `people.reset.title` · **English:** Make a reset link for {name}? · **简体中文:** 给 {name} 生成重置链接？
- `people.reset.body` · **English:** You get a link that works once, for 24 hours. Whoever opens it can set a new passphrase for this account, and that includes you. When it is used, {name} is signed out on every device, their connected apps stop working, and they see a notice and a line in their own audit. · **简体中文:** 你会得到一个只能使用一次、24 小时内有效的链接。谁打开它，谁就能为这个账户设置新口令，包括你自己。链接被使用后，{name} 会在所有设备上被登出，已连接的应用停止工作，并在自己的记录里看到一条通知。
- `people.reset.confirm` · **English:** Create the link · **简体中文:** 生成链接
- `people.reset.linkTitle` · **English:** Reset link for {name} · **简体中文:** {name} 的重置链接
- `people.reset.linkLabel` · **English:** Reset link · **简体中文:** 重置链接
- `people.reset.shownOnce` · **English:** This link is shown only now. Copy it and give it to {name}; it cannot be shown again. A newer link replaces this one. · **简体中文:** 这个链接只在此刻显示。请复制并交给 {name}，之后无法再次显示。新生成的链接会让这一个失效。
- `people.reset.expires` · **English:** Works once, until {when}. · **简体中文:** 只能使用一次，有效期至 {when}。
- `people.remove.title` · **English:** Remove {name} for good? · **简体中文:** 永久移除 {name}？
- `people.remove.body` · **English:** This deletes the account and everything in it: readings, people, attachments and settings. It cannot be undone. Backups keep a copy until they rotate out. · **简体中文:** 这会删除账户以及其中的一切：占卜记录、人物、附件和设置，无法恢复。备份会保留一份副本，直到它被轮换掉。
- `people.remove.type` · **English:** Type the username {username} to confirm · **简体中文:** 输入用户名 {username} 来确认
- `people.remove.passphrase` · **English:** Your passphrase · **简体中文:** 你的口令
- `people.remove.confirm` · **English:** Remove for good · **简体中文:** 永久移除

## The pages a link opens

- `people.invalid.title` · **English:** This link is not valid · **简体中文:** 这个链接无效
- `people.invalid.back` · **English:** Continue · **简体中文:** 继续
- `people.accept.title` · **English:** You are invited to Seshatlas · **简体中文:** 你受邀加入 Seshatlas
- `people.accept.lead` · **English:** Choose a username, say what to call you and set a passphrase. Your journal will be yours alone. · **简体中文:** 选一个用户名，告诉我们怎么称呼你，再设置口令。你的日记只属于你自己。
- `people.accept.username` · **English:** Username · **简体中文:** 用户名
- `people.accept.name` · **English:** Your name · **简体中文:** 你的名字
- `people.accept.nameHint` · **English:** What the app calls you. · **简体中文:** 应用对你的称呼。
- `people.accept.submit` · **English:** Join · **简体中文:** 加入
- `people.accept.signedIn` · **English:** This browser is signed in as someone else. Joining signs that account out here. · **简体中文:** 这个浏览器已登录了另一个账户。加入后，该账户会在这里被登出。
- `people.reset.accept.title` · **English:** Set a new passphrase · **简体中文:** 设置新口令
- `people.reset.accept.lead` · **English:** An administrator of this server gave you this link. Setting a new passphrase signs this account out on every other device and disconnects its apps. · **简体中文:** 这台服务器的管理员给了你这个链接。设置新口令后，这个账户会在其他所有设备上被登出，已连接的应用也会断开。
- `people.reset.accept.submit` · **English:** Save the passphrase · **简体中文:** 保存口令

## The notice after a reset

- `people.notice.title` · **English:** An administrator reset your passphrase · **简体中文:** 管理员重置了你的口令
- `people.notice.body` · **English:** Your passphrase was reset with a link from an administrator on {when}. Every device and connected app that was signed in was signed out. If you did not expect this, change your passphrase in Settings and tell the person who runs this server. · **简体中文:** 你的口令在 {when} 被管理员用链接重置。之前登录的所有设备和已连接的应用都已被登出。如果你没有预料到这件事，请在设置里再次更改口令，并告诉运行这台服务器的人。
- `people.notice.dismiss` · **English:** Dismiss · **简体中文:** 关闭通知

## zh-TW (machine converted from zh-CN, not reviewed by a native reader)

The converter writes 賬戶 where Taiwan writes 帳戶 and 這臺 where 這台 is usual (the same two spots as the MU.1b note); it writes 使用者名稱 for 用户名, the usual Taiwan form. No override was added, to keep the converter table unchanged.
