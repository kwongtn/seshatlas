# MU.4: zh-CN wording for review (the account on the consent screen, the two levels of the MCP switch)

Written 2026-11-19 by the MU.4 writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/mcp.ts` (the existing `mcp` area, additive keys only), generated `zh-TW/mcp.ts`. The orchestrator merges this file into `docs/WORDING-REVIEW.md` as the subsection "MU (multi-user): connected apps and the MCP switch (MU.4)". Mechanics only (P2). Terms follow what the `mcp` area already uses: 应用 for app, 令牌 for token, 账号 for account in this area (MU.1b's `common.ts` says 账户 in its error texts: the two spellings now sit in different catalogs; pick one in review), 管理员 for administrator, 同意页 for the consent screen.

## The account on the consent screen and the permission dialog

- `mcp.account.label` · **English:** Account · **简体中文:** 账号 (the accessible name of the group)
- `mcp.account.signedIn` · **English:** Signed in as {name} ({username}) · **简体中文:** 当前登录：{name}（{username}）
- `mcp.account.signedInName` · **English:** Signed in as {name} · **简体中文:** 当前登录：{name} (shown when the server sent no username)
- `mcp.account.switch` · **English:** Not you? Switch account · **简体中文:** 不是你？切换账号 (ends this session; the login comes back to the same request)

## An app another account set up (error `APP_FOREIGN_USER`)

- `mcp.consent.foreign.title` · **English:** This app was set up by another account · **简体中文:** 这个应用是由另一个账号添加的
- `mcp.consent.foreign.body` · **English:** An app belongs to the account that first approved it, and only that account can authorise it again. Nothing was shared and nothing about the app changed. To use it with this account, add the app again from this account: start the connection again from the app while you are signed in here. If this is not the account you meant, use “Not you? Switch account” above. · **简体中文:** 应用属于第一个批准它的账号，只有那个账号能再次授权它。没有分享任何内容，应用也没有任何变化。想在这个账号下使用它，请从这个账号重新添加：在这里登录的状态下，从应用那边重新发起连接。如果这不是你要用的账号，请点上面的“不是你？切换账号”。
- `mcp.consent.closed.account` · **English:** A request belongs to the account that opened it. If you expected to answer it here, check the account named above. · **简体中文:** 请求属于打开它的那个账号。如果你本想在这里回应它，请看上面写的账号对不对。 (An extra line under "This request has ended": an unknown request and one held by another account look the same on purpose.)
- `mcp.consent.off.own` · **English:** MCP is switched off for your account. This server allows MCP, but your own switch is off, so this request cannot be answered. Nothing was shared. To connect the app, switch MCP on for your account under Connected apps, then start again from the app. · **简体中文:** 你的账号已关闭 MCP。这台服务器允许 MCP，但你自己的开关是关的，所以这个请求无法回应。没有分享任何内容。要连接这个应用，请先在“已连接的应用”里为你的账号打开 MCP，再从应用那边重新开始。

## The switch: the instance level (an administrator's)

- `mcp.switch.instance.label` · **English:** Allow apps on this server · **简体中文:** 允许这台服务器上的应用连接
- `mcp.switch.instance.hint` · **English:** Off by default. When it is off, nothing outside this server can connect for anyone here: the MCP address and the sign-in addresses answer as if they did not exist. Turning it on connects nothing by itself: each person also switches MCP on for their own account and approves every app themselves. · **简体中文:** 默认关闭。关闭时，这台服务器之外的任何程序对这里的所有人都连不上：MCP 地址和登录地址的反应就像它们根本不存在。打开它本身不会连接任何东西：每个人还要为自己的账号打开 MCP，并亲自批准每个应用。
- `mcp.switch.instance.offHint` · **English:** While this is off, no account on this server can connect an app. Each person’s own switch is kept for when you turn it on. · **简体中文:** 这个开关关闭时，这台服务器上的任何账号都不能连接应用。每个人自己的开关会保留，等你打开后再生效。
- `mcp.switch.instance.confirm.title` · **English:** Allow apps on this server? · **简体中文:** 允许这台服务器上的应用连接？
- `mcp.switch.instance.confirm.reach` · **English:** Turning it on opens two doors on this server for every account: the MCP address, where a connected app asks for things, and the sign-in addresses, where a new app can ask to be connected. · **简体中文:** 打开后，这台服务器会为每个账号开放两扇门：MCP 地址（已连接的应用在这里请求内容）和登录地址（新应用在这里请求连接）。
- `mcp.switch.instance.confirm.safe` · **English:** Nothing is shared by turning it on. An account is not connected until its owner switches MCP on for it, and an app reads nothing until that person approves it on a consent screen. Nobody, you included, can approve an app for someone else. · **简体中文:** 打开本身不会分享任何东西。账号的主人为自己打开 MCP 之前，该账号不会被连接；应用在对应的人于同意页批准之前，什么也读不到。包括你在内，没有人能替别人批准应用。
- `mcp.switch.instance.confirm.anyone` · **English:** While it is on, anyone who can reach this server may register an app and ask to connect; each request waits for the account holder who opens it. You can switch this off again at any time, which turns MCP off for everyone here at once. · **简体中文:** 打开期间，任何能访问这台服务器的人都可以注册应用并请求连接；每个请求都等着打开它的账号主人来决定。你随时可以再关闭它，这会让这里所有人的 MCP 立即一起关闭。
- `mcp.switch.instance.on.done` · **English:** MCP is allowed on this server. Each person still switches it on for their own account. · **简体中文:** 这台服务器已允许 MCP。每个人仍需为自己的账号打开它。
- `mcp.switch.instance.off.done` · **English:** MCP is off for the whole server. Everyone’s apps and tokens are kept, but nothing can use them until you allow it again. · **简体中文:** 整台服务器的 MCP 已关闭。大家的应用和令牌都保留着，但在你重新允许之前谁也用不了。

## The switch: the personal level (everyone's own)

- `mcp.switch.own.label` · **English:** Let apps connect to my account · **简体中文:** 允许应用连接我的账号
- `mcp.switch.own.hint` · **English:** Off by default, and yours alone: nobody else on this server can switch it for you. While it is off, your apps and tokens are kept but cannot be used, even if the server allows MCP, and turning it on again brings them back as they were. · **简体中文:** 默认关闭，而且只属于你：这台服务器上没有别人能替你打开。关闭时，即使服务器允许 MCP，你的应用和令牌也只是保留着、无法使用；重新打开后，它们恢复原样。
- `mcp.switch.own.instanceOff` · **English:** The administrator has not allowed MCP on this server, so nothing can connect yet. Your choice is kept for when they do. · **简体中文:** 管理员还没有允许这台服务器使用 MCP，所以暂时什么也连不上。你的选择会保留，等他们允许后生效。
- `mcp.switch.own.confirm.title` · **English:** Let apps connect to your account? · **简体中文:** 允许应用连接你的账号？
- `mcp.switch.own.confirm.reach` · **English:** Turning it on lets an app that you approve reach your journal through this server’s MCP address. Other accounts are not affected: each account has its own switch and its own apps. · **简体中文:** 打开后，你批准的应用可以通过这台服务器的 MCP 地址读取你的日记。其他账号不受影响：每个账号有自己的开关和自己的应用。
- `mcp.switch.own.confirm.waiting` · **English:** MCP is not allowed on this server at the moment, so nothing can connect until the administrator allows it. Your choice is kept. · **简体中文:** 这台服务器目前不允许使用 MCP，所以在管理员允许之前什么也连不上。你的选择会保留。
- `mcp.switch.own.on.done` · **English:** MCP is on for your account. Apps can ask to connect; none can read anything until you approve it. · **简体中文:** 你的账号已打开 MCP。应用可以请求连接；在你批准之前，没有哪个能读到任何内容。
- `mcp.switch.own.off.done` · **English:** MCP is off for your account. Your apps and tokens are kept, but nothing can use them until you switch it on again. · **简体中文:** 你的账号已关闭 MCP。你的应用和令牌都保留着，但在你重新打开之前谁也用不了。

## Why the Connected apps screen says MCP is off

- `mcp.apps.status.offOwn` · **English:** MCP is switched off for your account, so none of your apps can connect. They are kept below, and nothing can use them until you switch it on again. · **简体中文:** 你的账号已关闭 MCP，所以你的应用都连不上。它们保留在下面，在你重新打开之前谁也用不了。
- `mcp.apps.status.offInstance` · **English:** The administrator has not switched MCP on for this server, so no app can connect for anyone. Your apps and tokens are kept below. · **简体中文:** 管理员还没有为这台服务器打开 MCP，所以所有人的应用都连不上。你的应用和令牌保留在下面。

Unchanged and still shown: on a one-person instance, an older server and under the operator's lock, the single switch ("Let apps connect", 允许应用连接) and the operator-lock texts of the previous round.

## zh-TW (machine converted from zh-CN, not reviewed by a native reader)

No override was added. Things to look at: the converter writes 賬號 for 账号 where Taiwan writes 帳號 (the same as MU.1b's 賬戶), 連線 for 连接 (the area already did), 登入 for 登录, 新增 for 添加, and 目前登入 for 当前登录. The long sentences were converted word by word.
