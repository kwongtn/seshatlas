import type { Catalog } from '../catalog-types.js';
import type en from '../en/rectify-run.js';

export default {
  'rectify.run.region': '搜索',
  'rectify.run.where.browser-worker': '在此浏览器',
  'rectify.run.where.server': '在服务器',
  'rectify.run.time.seconds': '{n} 秒',
  'rectify.run.time.minutes': '{n} 分钟',
  'rectify.run.time.hours': '{n} 小时',

  // 搜索之前：“运行”级别的提示，“确认”级别的更强确认，“自动”级别的一句话。
  'rectify.run.auto': '这次搜索很短，每次改动后自动运行。',
  'rectify.run.run': '运行搜索',
  'rectify.run.retry': '重试',
  'rectify.run.warn.title': '搜索开始之前',
  'rectify.run.warn.where.browser-worker': '搜索在此浏览器中、在这台设备上运行。',
  'rectify.run.warn.where.server': '搜索在服务器上运行。',
  'rectify.run.warn.battery': '在手机或用电池的笔记本上，设备可能发热，电量也下降得更快。',
  'rectify.run.warn.cancel': '中途停止不损失任何内容：回答照常保存，之前的结果也保留。',
  'rectify.run.confirm.title': '这次搜索较大',
  'rectify.run.confirm.narrow': '先缩小搜索范围，可以更快：',
  'rectify.run.confirm.toSetup': '缩短日期范围，或减少要尝试的组合（设置）',
  'rectify.run.confirm.toQuestions': '回答一个能限定日期的问题（问题）',
  'rectify.run.confirm.go': '仍然运行',
  'rectify.run.confirm.server': '改在服务器上运行',

  // 运行中。
  'rectify.run.progress.title': '搜索进行中（{where}）',
  'rectify.run.progress.label': '搜索进度',
  'rectify.run.progress.count': '{done} / {total}',
  'rectify.run.progress.left': '本步骤约剩 {time}。',
  'rectify.run.progress.leftNone': '正在估算剩余时间…',
  'rectify.run.progress.safe': '取消不损失任何内容。',
  'rectify.run.cancel': '取消搜索',
  'rectify.run.preparing': '正在准备搜索…',
  'rectify.run.phase.prepare': '准备',
  'rectify.run.phase.tz': '民用时间数据',
  'rectify.run.phase.pillars': '四柱',
  'rectify.run.phase.sun': '日出日落',
  'rectify.run.phase.angles': '上升点与天顶的角度',
  'rectify.run.phase.intersect': '合并回答',
  'rectify.run.phase.charts': '紫微命盘',
  'rectify.run.phase.soft': '软性技术',
  'rectify.run.phase.rank': '为时间窗排序',
  'rectify.run.phase.questions': '挑选下一个问题',
  'rectify.run.live.running': '搜索已开始。',
  'rectify.run.live.done': '搜索已结束。',
  'rectify.run.live.stopped': '搜索已停止。',

  // 结束之后。
  'rectify.run.done': '结果是最新的（{where}计算）。',
  'rectify.run.earlier': '当前显示的结果来自之前的回答或设置，在新的搜索结束之前一直保留。',
  'rectify.run.stale.engine': '已保存的结果由较旧版本的引擎得出。新的搜索结束后取而代之。',
  'rectify.run.stale.pack': '已保存的结果由较旧版本的问题包得出。新的搜索结束后取而代之。',

  // 无法运行。
  'rectify.run.blocked.unsaved': '有些改动尚未保存，所以不进行搜索。内容仍保留在此页面。',
  'rectify.run.blocked.no_pack': '无法载入问题包，所以不能搜索。',
  'rectify.run.blocked.no_runner':
    '此处没有能运行这次搜索的环境：浏览器做不到，服务器已关闭或无法连接。',
  'rectify.run.blocked.range_out_of_span':
    '日期范围超出了 {from} 至 {to}，即计算所测量的范围。请在“设置”中修改。',
  'rectify.run.blocked.too_many_variants':
    '时钟规则、惯例、出生地和性别的组合太多。请在“设置”中减少。',
  'rectify.run.blocked.prepare_failed': '搜索无法准备。',
  'rectify.run.setup': '打开设置',

  // 没有得出结果就结束的搜索。回答始终不受影响。
  'rectify.run.fail.title': '搜索没有完成',
  'rectify.run.fail.kept': '回答已保存，仍可修改。',
  'rectify.run.fail.WORKER_LOST': '搜索进行时浏览器长时间没有响应，搜索已被停止。',
  'rectify.run.fail.TIME_BUDGET': '搜索超过了服务器允许的时间上限，已被停止。',
  'rectify.run.fail.MEMORY': '搜索需要的内存超过了该运行环境所给的上限，已被停止。',
  'rectify.run.fail.UNAVAILABLE': '这次搜索需要的某项计算，在该运行环境中不可用。',
  'rectify.run.fail.INPUT_INVALID': '搜索的输入被拒绝。日期范围或组合数量可能超出了允许的范围。',
  'rectify.run.fail.INTERNAL': '搜索失败，原因应用无法说明。',
  'rectify.run.fail.COMPUTE_TOO_LARGE':
    '服务器认为这次搜索对它而言太大，予以拒绝。请缩小搜索，或在此浏览器中运行。',
  'rectify.run.fail.COMPUTE_BUSY': '服务器正忙于另一次搜索。请稍后再试，或在此浏览器中运行。',
  'rectify.run.fail.busyConcurrent': '此账户的另一次搜索仍在服务器上运行。',
  'rectify.run.fail.busyDaily': '今天的服务器搜索次数已用完。',
  'rectify.run.fail.disabledOperator':
    '这台服务器的运营者已关闭服务器计算，所以这次搜索改在此浏览器中运行。',
  'rectify.run.fail.disabledPerson': '“设置”中已关闭服务器计算，所以这次搜索改在此浏览器中运行。',
  'rectify.run.fail.useBrowser': '在此浏览器中运行',
  'rectify.run.fail.useServer': '在服务器上运行',

  // 针对整个案例、而不是某一次搜索的提示。
  'rectify.run.span.line':
    '也可以搜索这里测量过的整个范围，{from} 至 {to}。这是一次很长的搜索，所以先显示预计耗时，再决定是否运行。',
  'rectify.run.span.button': '搜索整个范围（{from} 至 {to}）',
  'rectify.run.offline': '无法连接到服务器，所以搜索只在此浏览器中运行。',
  'rectify.run.tzDiffers':
    '此浏览器的民用时间数据与记录此案例时所用的数据不同。时间窗里的钟点可能因过去的时钟规则而有出入。',

  // 此处无法运行的部分，并说明原因。
  'rectify.run.unavail.title': '此处无法运行',
  'rectify.run.unavail.hint': '没有任何内容被悄悄丢掉：无法运行的部分在这里列出，并且不计入结果。',
  'rectify.run.unavail.question': '问题“{name}”',
  'rectify.run.unavail.technique': '技术“{name}”',
  'rectify.run.unavail.row': '{what}：{reason}它需要{need}。',
  'rectify.run.unavail.reason.server_disabled_by_operator':
    '这台服务器的运营者已关闭服务器计算，而此处没有其他运行环境提供它。',
  'rectify.run.unavail.reason.server_disabled_by_person':
    '“设置”中已关闭服务器计算，而此处没有其他运行环境提供它。',
  'rectify.run.unavail.reason.no_runner_provides': '此处可用的运行环境都不提供它。',
  'rectify.run.cap.pillars': '四柱计算器',
  'rectify.run.cap.sun': '日出日落计算器',
  'rectify.run.cap.angles': '角度计算器',
  'rectify.run.cap.civilTime': '民用时间数据',
  'rectify.run.cap.ziwei': '紫微命盘计算器',
  'rectify.run.cap.astronomy': 'astronomy-engine 星历',
  'rectify.run.cap.swiss': '瑞士星历表（只有服务器具备）',

  // 软性阶段（MRE.6 SW）：把规则包的规则，对搜索留下的时间窗逐一计数。它只重新排序，不删除任何时间窗。只写机制：在哪里运行、耗时多少、进行到哪一步、为何结束。
  'rectify.run.soft.title': '软性规则',
  'rectify.run.soft.auto': '这次计数很短，每次搜索之后自动运行。',
  'rectify.run.soft.run': '计数软性规则',
  'rectify.run.soft.warn.title': '软性规则计数开始之前',
  'rectify.run.soft.confirm.title': '这次计数较大',
  'rectify.run.soft.confirm.narrow': '减少技法，或减少时间窗，可以更快：',
  'rectify.run.soft.confirm.toSetup': '少勾选几项技法（设置）',
  'rectify.run.soft.confirm.toQuestions': '回答一个能缩小时间窗的问题（问题）',
  'rectify.run.soft.confirm.go': '仍然计数',
  'rectify.run.soft.progress.title': '软性规则计数进行中（{where}）',
  'rectify.run.soft.preparing': '正在准备软性规则的计数…',
  'rectify.run.soft.none':
    '已勾选的技法在此处都无法运行，所以没有计数。“此处无法运行”的列表写明了原因。',
  'rectify.run.soft.done': '软性计数已是最新（{where}）。它只重新排序，没有删除任何时间窗。',
  'rectify.run.soft.earlier': '所显示的软性计数来自之前的技法或设置，在新的计数完成之前保持不变。',
  'rectify.run.soft.fail.title': '软性计数没有完成',
  'rectify.run.soft.fail.kept': '搜索得出的时间窗保持不变。',
  'rectify.run.soft.live.running': '软性计数已开始。',
  'rectify.run.soft.live.done': '软性计数已完成。',
  'rectify.run.soft.live.stopped': '软性计数已停止。',

  // 搜索旁的人生事件（RunPanel）：已录入几条，以及是否用于时间窗排序。事件只重新排序，不删除时间窗。
  'rectify.run.events.none': '人生事件：尚未录入。可在“人生事件”页添加。',
  'rectify.run.events.off': '人生事件：已录入 {n} 条；排序已关闭（设置）。',
  'rectify.run.events.noTechniques': '人生事件：已录入 {n} 条；此包未列出任何技法，因此没有排序。',
  'rectify.run.events.noneTicked': '人生事件：已录入 {n} 条；没有勾选技法（设置），因此没有排序。',
  'rectify.run.events.preparing': '人生事件：已录入 {n} 条；正在确认哪些技法可在此处运行…',
  'rectify.run.events.blocked':
    '人生事件：已录入 {n} 条；已勾选的技法在此处都无法运行，因此没有排序。{reason}',
  'rectify.run.events.ranking': '人生事件：已录入 {n} 条；{m} 项技法正在为时间窗排序。',
  'rectify.run.events.rankingSome':
    '人生事件：已录入 {n} 条；{m} 项技法正在为时间窗排序，{k} 项在此处无法运行（见下方列表）。',
} satisfies Catalog<typeof en>;
