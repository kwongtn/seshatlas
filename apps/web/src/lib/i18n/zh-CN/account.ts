import type { Catalog } from '../catalog-types.js';
import type en from '../en/account.js';

export default {
  'account.title': '你的账户',
  'account.lead': '把你的数据带走，或者删除这个账户。这台服务器上的其他人都看不到这些。',

  'account.export.title': '下载我的数据',
  'account.export.body':
    '这个账户里的一切，以普通文件的形式打包成一个 zip：你的日记、人物与事物、设置和审计记录，连同你的照片。它在你点击时才打包，不会保存在服务器上。',
  'account.export.size':
    '照片总共不超过 512 MiB 时，可以一次下载。如果超过了，运行这台服务器的人可以用 seshatctl 替你导出。',
  'account.export.button': '下载我的数据',

  'account.delete.title': '删除我的账户',
  'account.delete.lead': '立即清除这个账户在这台服务器上的一切，无法撤销。',
  'account.delete.open': '删除我的账户',
  'account.delete.dialogTitle': '删除你的账户？',
  'account.delete.erases': '这会立刻、永久地清除这个账户在这台服务器上的一切：',
  'account.delete.listJournal': '你的占卜记录、人物与事物、照片、报告、笔记、设置和审计记录',
  'account.delete.listApps': '你已连接的应用，以及所有设备上的登录',
  'account.delete.cannot': '清除后无法恢复。如果想留一份副本，请先下载你的数据。',
  'account.delete.staysTitle': '仍会保留的东西',
  'account.delete.stayBackups':
    '服务器已经做好的备份会保留一份副本，直到更新的备份把它替换掉（默认保留最近 7 份）。',
  'account.delete.stayOperator': '运行这台服务器的人，在应用之外可能仍有副本。',
  'account.delete.stayShared':
    '如果同一份照片文件也被这台服务器上的另一个账户持有，它会留在原处，归那个账户所有。',
  'account.delete.lastAdmin': '最后一位管理员不能删除自己的账户。请先让另一个人成为管理员。',
  'account.delete.type': '输入你的用户名 {username} 来确认',
  'account.delete.passphrase': '你的口令',
  'account.delete.mismatch': '你输入的用户名与这个账户不符。',
  'account.delete.confirm': '删除我的账户',
  'account.delete.done': '你的账户已从这台服务器删除。',
} satisfies Catalog<typeof en>;
