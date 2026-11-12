import type { Catalog } from '../catalog-types.js';
import type en from '../en/rectify-events.js';

export default {
  'rectify.ev.title': '人生事件',
  'rectify.ev.lead':
    '这里可以录入案例所涉之人的带日期的人生事件，每一类可录入多条。每一类、每一条都是可选的。',
  'rectify.ev.loadFailed': '无法打开这个案例。',
  'rectify.ev.noPack':
    '尚未安装反推出生时间的问题包，因此没有可列出的事件类别。问题包在“设置”的“方法包”中选择。',
  'rectify.ev.noKinds': '当前使用的问题包没有事件类问题，这里没有可录入的内容。',

  'rectify.ev.how.title': '录入的内容如何使用',
  'rectify.ev.how.arithmetic':
    '每个带日期的事件，都在每个候选时间窗内与规则包中对应的规则逐条比对，并给出成立的规则数。事件只调整时间窗的次序，不剔除任何一个。这些技法未经验证。',
  'rectify.ev.how.guess': '标为“猜的”的条目保存在案例中，但不参与比对。',
  'rectify.ev.how.private':
    '人生事件属于敏感信息。它们只保存在本服务器的数据库中，不出现在任何导出、打包、剪贴板复制或 MCP 工具里；永久删除案例时一并删除。',
  'rectify.ev.how.leave': '“跳过”“不知道”“不想说”的效果相同：这一类不参与比对。',
  'rectify.ev.softOff':
    '本案例未开启软性技法，因此条目只保存、暂不比对。软性技法在“设置”步骤中开启。',
  'rectify.ev.softOffLink': '打开“设置”步骤',

  'rectify.ev.count': '{n, plural, other {已录入 # 个事件}}',
  'rectify.ev.removed': '已移除一条。',
  'rectify.ev.undo': '撤销',

  'rectify.ev.add': '添加一条',
  'rectify.ev.addNamed': '添加一条：{what}',
  'rectify.ev.edit': '编辑',
  'rectify.ev.editNamed': '编辑第 {n} 条：{what}',
  'rectify.ev.remove': '移除',
  'rectify.ev.removeNamed': '移除第 {n} 条：{what}',
  'rectify.ev.full': '{n, plural, other {这一类最多 # 条。}}',
  'rectify.ev.entry': '{date} · {exact} · {sure}',
  'rectify.ev.leaveNamed':
    '{state, select, skipped {跳过} unknown {不知道} declined {不想说} other {{state}}}：{what}',
  'rectify.ev.leave.skipped': '跳过',
  'rectify.ev.leave.unknown': '不知道',
  'rectify.ev.leave.declined': '不想说',
  'rectify.ev.left':
    '{state, select, skipped {已跳过。} unknown {已标为“不知道”。} declined {已标为“不想说”。} other {{state}}}这一类不参与比对。',
  'rectify.ev.reopen': '还是录入日期',
  'rectify.ev.reopenNamed': '还是录入日期：{what}',

  'rectify.ev.form.new': '新的一条',
  'rectify.ev.form.edit': '第 {n} 条',
  'rectify.ev.field.precision': '日期精确到什么程度',
  'rectify.ev.precision':
    '{id, select, year {精确到年} month {精确到月} day {精确到日} unsure {不确定} other {{id}}}',
  'rectify.ev.precisionHint':
    '“年”“月”“日”按所选的长度比对日期。“不确定”无论还填了什么，都只按年比对。',
  'rectify.ev.field.year': '年',
  'rectify.ev.field.month': '月（1 到 12）',
  'rectify.ev.field.day': '日',
  'rectify.ev.field.confidence': '这个日期有多确定',
  'rectify.ev.confidence':
    '{id, select, certain {确定} think_so {我想是这样} guess {猜的} other {{id}}}',
  'rectify.ev.confidenceHint': '“猜的”保存在案例中，但不参与比对。',
  'rectify.ev.field.note': '备注',
  'rectify.ev.noteHint': '可不填，最多 200 个字符。不必写姓名。',
  'rectify.ev.save': '保存这一条',
  'rectify.ev.cancel': '取消',
  'rectify.ev.invalid': '这个日期不完整，或根本不存在。年份范围是 1850 到 2100。请检查上面的各项。',

  'rectify.ev.link': '添加人生事件',
} satisfies Catalog<typeof en>;
