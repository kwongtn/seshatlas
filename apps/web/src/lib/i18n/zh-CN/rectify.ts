import type { Catalog } from '../catalog-types.js';
import type en from '../en/rectify.js';

export default {
  'rectify.saved.saving': '正在保存…',
  'rectify.saved.saved': '已保存',
  'rectify.saved.failed': '未能保存。输入的内容仍保留在此页面。',
  'rectify.saved.retry': '重试',

  'rectify.meter.title': '可行时间',
  'rectify.meter.before': '之前',
  'rectify.meter.after': '现在',
  'rectify.meter.windows': '{n} 个时间窗',
  'rectify.meter.days': '{n} 天',
  'rectify.meter.hours': '每天 {hours} 小时',
  'rectify.meter.none': '尚未计算。',
  'rectify.meter.empty': '没有任何时间能同时符合这些回答。',
  'rectify.meter.left': '约剩 {percent}% 的时间。',
  'rectify.meter.leftTiny': '剩余时间不足 1%。',
  'rectify.meter.summary':
    '从 {fromWindows}、{fromDays}、{fromHours}，到 {toWindows}、{toDays}、{toHours}。',
  'rectify.meter.summaryOnly': '{windows}、{days}、{hours}。',

  'rectify.caveat.title': '它能做什么，不能做什么',
  'rectify.caveat.windows':
    '它根据所提供的事实缩小可能的出生时间，列出的是时间窗，绝不是唯一确定的某一分钟。',
  'rectify.caveat.more': '更多关于局限',
  'rectify.caveat.place': '它无法找出一个人出生在哪里。出生地需自行填写，只用来缩小搜索范围。',
  'rectify.caveat.memory':
    '结果只和回答一样可靠。一个错误的回答可能把真正的时间排除掉，所以应用把无法同时成立的回答指出来。',
  'rectify.caveat.civil':
    '各地、各年代的历史时钟规则并不相同。可以试几种，每个时间窗都会注明它采用哪一种。',

  'rectify.compute.title': '大型搜索',
  'rectify.compute.switch': '在服务器上运行大型搜索',
  'rectify.compute.hint':
    '搜索先在本浏览器中运行。开启后，浏览器做不到的部分（例如需要瑞士星历表的计算）也交给服务器；关闭后，这些部分列为“不可用”。',
  'rectify.compute.available': '此处可使用服务器计算。',
  'rectify.compute.unavailable': '此处无法使用服务器计算。',
  'rectify.compute.locked':
    '这台服务器的运营者已关闭服务器计算。所作的选择仍被保留，但在运营者重新开启之前不起作用。',
  'rectify.compute.limit.seconds': '每次搜索在服务器上最长运行 {n} 秒。',
  'rectify.compute.limit.perDay': '每天最多 {n} 次服务器搜索。',
  'rectify.compute.limit.concurrent': '同一时间最多 {n} 次搜索。',
  'rectify.compute.privacy':
    '在浏览器中搜索时，搜索本身的内容不发送到服务器的计算通道或其日志。已保存的案例（含回答和备注）无论如何都存放在服务器上。',
  'rectify.packs.pointer': '问题来自反推出生时间的方法包。请在“方法包”中选择目前使用的包。',

  // 案例外壳（U0b）：返回的路径、案例的各个步骤，以及案例无法打开时的提示。
  'rectify.shell.back': '全部案例',
  'rectify.shell.tabs': '本案例的步骤',
  'rectify.shell.skip': '跳到本步骤的标题',
  'rectify.shell.loadFailed': '无法打开此案例。',
  'rectify.tab.setup': '设置',
  'rectify.tab.questions': '问题',
  'rectify.tab.events': '人生事件',
  'rectify.tab.candidates': '候选时间窗',
  'rectify.tab.review': '复核',

  // 一行预计耗时（EstimateBox）：搜索在哪里运行、大约需要多久。只是算术。
  'rectify.estimate.none': '暂无预计耗时。',
  'rectify.estimate.line': '预计耗时（{where}）：{range}。',
  'rectify.estimate.where.browser-worker': '在此浏览器',
  'rectify.estimate.where.server': '在服务器',
  'rectify.estimate.under': '不到 1 秒',
  'rectify.estimate.range': '约 {low} 到 {high} {unit}',
  'rectify.estimate.about': '约 {high} {unit}',
  'rectify.estimate.unit.seconds': '秒',
  'rectify.estimate.unit.minutes': '分钟',
  'rectify.estimate.unit.hours': '小时',
  'rectify.estimate.note.range_over_default': '日期范围超过 20 年。',
  'rectify.estimate.note.range_over_confirm': '日期范围超过 60 年，同样的四柱在其中重复出现多次。',
  'rectify.estimate.note.many_variants': '要尝试的时钟规则、惯例、出生地和性别的组合很多。',
  'rectify.estimate.note.charts_capped': '命盘数量设有上限，超出的部分计为已跳过。',
  'rectify.estimate.note.soft_on': '软性证据已开启，所以填写的事件也一并计分。',
  'rectify.estimate.note.no_range':
    '还没有可搜索的日期范围，所以不进行搜索。填写范围或日期回答后即可开始。',
} satisfies Catalog<typeof en>;
