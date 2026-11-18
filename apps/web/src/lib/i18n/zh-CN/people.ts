import type { Catalog } from '../catalog-types.js';
import type en from '../en/people.js';

export default {
  'people.honest':
    '运行这台服务器的人在技术上可以读取文件。在应用里，除了你自己，没有人能读你的日记。重置口令会让管理员能接管一个账户；成员会收到通知，所有设备上的登录和已连接的应用都会被登出。',

  'people.settings.title': '成员',
  'people.settings.lead':
    '邀请别人加入、停用某个账户，或交出一个用来设置新口令的链接。你能看到谁有账户、占用多少空间，永远看不到任何人写了什么。',
  'people.settings.open': '打开成员页面',

  'people.title': '成员',
  'people.lead': '这台服务器上的账户。每个人的日记都只属于自己，管理员也不例外。',
  'people.loadFailed': '无法载入成员列表。',
  'people.limit': '账户与未使用的邀请：{max} 个名额中已用 {count} 个。',
  'people.full':
    '已经没有名额了：账户与未使用的邀请加起来已达上限 {max}。上限由运行服务器的人设置（SESHATLAS_MAX_USERS）。',

  'people.you': '你',
  'people.role.admin': '管理员',
  'people.role.member': '成员',
  'people.status.active': '正常',
  'people.status.disabled': '已停用',
  'people.row.lastLogin': '上次登录',
  'people.row.never': '从未',
  'people.row.sessions': '登录于',
  'people.row.devices': '{count, plural, other {# 台设备}}',
  'people.row.attachments': '附件',
  'people.row.quota': '空间上限',
  'people.row.noLimit': '不限',
  'people.row.username': '用户名',
  'people.act.disable': '停用',
  'people.act.enable': '启用',
  'people.act.role': '更改角色',
  'people.act.reset': '重置链接',
  'people.act.remove': '移除',
  'people.act.named': '{action}：{name}',

  'people.invite.open': '邀请别人',
  'people.invite.title': '邀请别人',
  'people.invite.lead':
    '你会得到一个只能使用一次、72 小时内有效的链接。请你自己把它发给对方；用户名和口令由对方自己选。',
  'people.invite.role': '角色',
  'people.invite.member': '成员',
  'people.invite.admin': '管理员',
  'people.invite.roleHintMember': '成员只有一本属于自己的私人日记，没有别的权限。',
  'people.invite.roleHintAdmin':
    '管理员可以邀请和停用别人，也可以更改这台服务器的设置。但在应用里仍然不能读任何人的日记。',
  'people.invite.passphrase': '你的口令',
  'people.invite.passphraseHint': '邀请管理员时需要再输入一次。',
  'people.invite.create': '生成链接',
  'people.invite.linkLabel': '邀请链接',
  'people.invite.expires': '只能使用一次，有效期至 {when}。',
  'people.invite.shownOnce':
    '这个链接只在此刻显示。请复制并发给对方，之后无法再次显示。链接被使用之前，你可以在“未使用的邀请”里把它撤回。',
  'people.invite.tooMany': '已经有十个邀请尚未使用。请先撤回一个。',
  'people.invites.title': '未使用的邀请',
  'people.invites.empty': '没有未使用的邀请。',
  'people.invites.line': '{role} · {when} 到期',
  'people.invites.revoke': '撤回',
  'people.invites.revokeNamed': '撤回给{role}的邀请（{when} 到期）',

  'people.disable.title': '停用 {name}？',
  'people.disable.body':
    '{name} 会立刻在所有设备上被登出，已连接的应用也会停止工作。日记和文件保持原样。在你重新启用之前，没有人能登录这个账户。',
  'people.disable.confirm': '停用账户',
  'people.enable.title': '启用 {name}？',
  'people.enable.body':
    '{name} 可以用自己的口令重新登录。之前被登出的设备仍然是登出状态，已连接的应用需要重新连接。',
  'people.enable.confirm': '启用账户',
  'people.role.title': '更改 {name} 的角色？',
  'people.role.toAdmin':
    '{name} 会成为管理员：可以邀请和停用别人，也可以更改这台服务器的设置。但在应用里仍然不能读任何人的日记。',
  'people.role.toMember': '{name} 会成为成员：不再能使用成员页面和服务器设置。日记不受影响。',
  'people.role.passphrase': '你的口令',
  'people.role.passphraseHint': '请再输入一次口令来确认更改。',
  'people.role.confirm': '更改角色',
  'people.reset.title': '给 {name} 生成重置链接？',
  'people.reset.body':
    '你会得到一个只能使用一次、24 小时内有效的链接。谁打开它，谁就能为这个账户设置新口令，包括你自己。链接被使用后，{name} 会在所有设备上被登出，已连接的应用停止工作，并在自己的记录里看到一条通知。',
  'people.reset.confirm': '生成链接',
  'people.reset.linkTitle': '{name} 的重置链接',
  'people.reset.linkLabel': '重置链接',
  'people.reset.shownOnce':
    '这个链接只在此刻显示。请复制并交给 {name}，之后无法再次显示。新生成的链接会让这一个失效。',
  'people.reset.expires': '只能使用一次，有效期至 {when}。',
  'people.remove.title': '永久移除 {name}？',
  'people.remove.body':
    '这会删除账户以及其中的一切：占卜记录、人物、附件和设置，无法恢复。备份会保留一份副本，直到它被轮换掉。',
  'people.remove.type': '输入用户名 {username} 来确认',
  'people.remove.passphrase': '你的口令',
  'people.remove.confirm': '永久移除',

  'people.invalid.title': '这个链接无效',
  'people.invalid.back': '继续',
  'people.accept.title': '你受邀加入 Seshatlas',
  'people.accept.lead': '选一个用户名，告诉我们怎么称呼你，再设置口令。你的日记只属于你自己。',
  'people.accept.username': '用户名',
  'people.accept.name': '你的名字',
  'people.accept.nameHint': '应用对你的称呼。',
  'people.accept.submit': '加入',
  'people.accept.signedIn': '这个浏览器已登录了另一个账户。加入后，该账户会在这里被登出。',
  'people.reset.accept.title': '设置新口令',
  'people.reset.accept.lead':
    '这台服务器的管理员给了你这个链接。设置新口令后，这个账户会在其他所有设备上被登出，已连接的应用也会断开。',
  'people.reset.accept.submit': '保存口令',

  'people.notice.title': '管理员重置了你的口令',
  'people.notice.body':
    '你的口令在 {when} 被管理员用链接重置。之前登录的所有设备和已连接的应用都已被登出。如果你没有预料到这件事，请在设置里再次更改口令，并告诉运行这台服务器的人。',
  'people.notice.dismiss': '关闭通知',
} satisfies Catalog<typeof en>;
