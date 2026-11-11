// 备份、夜间任务与已登录设备（设置页）的中文文案。键为 'ops.<name>'，参数与英文一致。
import type en from '../en/ops.js';

export default {
  'ops.backups.title': '备份',
  'ops.backups.lead':
    '备份是把数据库、照片和卡包打成一个压缩包，存放在数据文件夹内。这是你的保险：请另外在别处也保留一份。',
  'ops.backups.run': '立即备份',
  'ops.backups.done': '备份已写入：{name}（{size}）。',
  'ops.backups.next': '下次夜间运行',
  'ops.backups.off': '夜间备份已关闭。',
  'ops.backups.lastBackup': '上次备份',
  'ops.backups.lastMirror': '上次镜像导出',
  'ops.backups.never': '从未',
  'ops.backups.encrypted': '新的备份已用你的 age 密钥加密。',
  'ops.backups.plain': '新的备份没有加密：拿到文件的人都能读到内容。',
  'ops.backups.plainHow':
    '想加密，请把 SESHATLAS_BACKUP_AGE_RECIPIENT 设为你的 age 公钥（见服务器 README 的“备份”一节）。',
  'ops.backups.listTitle': '压缩包（{count}）',
  'ops.backups.empty': '还没有备份。第一次夜间运行会写入一份，也可以按“立即备份”。',
  'ops.backups.col.name': '名称',
  'ops.backups.col.when': '写入时间',
  'ops.backups.col.size': '大小',
  'ops.backups.enc': '已加密',
  'ops.backups.listHint': '保留最新的 {keep} 份；每次备份后会删除更早的。',

  'ops.job.ok': '成功',
  'ops.job.failed': '失败',
  'ops.job.schedule': '夜间自动',
  'ops.job.manual': '你手动触发',
  'ops.job.line': '{when}（{how}）',
  'ops.job.size': '{size}',
  'ops.job.error': '原因：{error}',

  'ops.nightly.title': '夜间备份与镜像',
  'ops.nightly.lead':
    '在你设定的时间，服务器会写入一份备份并刷新纯文件镜像。任何内容都不会离开你的机器。',
  'ops.nightly.enabled': '每晚运行',
  'ops.nightly.enabledHint':
    '按你的时区（{tz}）计时。如果那时服务器没有运行，它会在启动后不久补跑。',
  'ops.nightly.time': '时间',
  'ops.nightly.timeInvalid': '请输入类似 03:30 的时间。',
  'ops.nightly.keep': '保留备份份数',
  'ops.nightly.keepHint': '每次新备份后会删除更早的压缩包。范围 1 到 60。',
  'ops.nightly.keepInvalid': '请输入 1 到 60 的整数。',

  'ops.sessions.title': '已登录的设备',
  'ops.sessions.lead': '每一个已登录的浏览器或设备。如果有不认识的，请让它退出登录，并更换口令。',
  'ops.sessions.current': '当前设备',
  'ops.sessions.device': '{os} 上的 {browser}',
  'ops.sessions.unknown': '未知设备',
  'ops.sessions.network': '网络 {network}',
  'ops.sessions.created': '登录于 {when}',
  'ops.sessions.lastSeen': '最近使用 {when}',
  'ops.sessions.expires': '到期 {when}',
  'ops.sessions.revoke': '退出登录',
  'ops.sessions.revokeLabel': '退出登录：{device}',
  'ops.sessions.revoked': '已让 {device} 退出登录。',
  'ops.sessions.others': '退出其他所有设备',
  'ops.sessions.othersDone':
    '{count, plural, =0 {没有其他已登录的设备。} other {已让 # 个其他设备退出登录。}}',
  'ops.sessions.onlyThis': '目前只有这台设备登录。',
  'ops.sessions.list': '已登录的会话',

  'error.JOB_RUNNING': '已有备份正在进行，请等它完成。',
  'error.BACKUP_FAILED': '无法写入备份。请检查数据文件夹的剩余空间和权限。',
  'error.SESSION_CURRENT': '这是你正在使用的设备。请改用菜单里的“退出登录”。',
  'error.COMPUTE_DISABLED': '这里已关闭服务器端计算。请改在浏览器中运行这次搜索。',
  'error.COMPUTE_TOO_LARGE': '这次搜索对服务器来说太大。请缩小范围，或在浏览器中运行。',
  'error.COMPUTE_BUSY': '服务器正忙于另一次搜索。请稍后再试。',
  'error.ADOPT_REPLACES_DOCUMENTED': '此人的出生资料有文件依据。请通过输入确认来替换。',
} satisfies Record<keyof typeof en, string>;
