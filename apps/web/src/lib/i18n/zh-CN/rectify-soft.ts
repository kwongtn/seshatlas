import type { Catalog } from '../catalog-types.js';
import type en from '../en/rectify-soft.js';

export default {
  // 开关与技法列表（SoftToggle）。
  'rectify.soft.toggle.title': '软性技法',
  'rectify.soft.toggle.switch': '用软性技法为时间窗排序',
  'rectify.soft.toggle.hint':
    '规则包中的规则与带日期的人生事件逐条比对。它们只调整时间窗的次序，不剔除任何一个。这些技法未经验证。',
  'rectify.soft.toggle.noPack': '问题包尚未载入，因此无法列出技法。',
  'rectify.soft.toggle.noTechniques':
    '当前使用的包没有技法。请在“方法包”中选用“反推出生时间：含软性技法”（rectification-soft）。',
  'rectify.soft.toggle.packs': '打开方法包',
  'rectify.soft.toggle.list': '要比对的技法',
  'rectify.soft.toggle.rules': '{n} 条规则',
  'rectify.soft.toggle.none': '没有勾选任何技法，因此不计数。',
  'rectify.soft.toggle.missing': '已勾选的技法中有 {n} 个不在当前使用的包里，已忽略。',
  'rectify.soft.toggle.max': '最多可勾选 {n} 个技法。',

  // 始终出现的提醒（SoftPanel）。
  'rectify.soft.caveat.title': '关于软性证据',
  'rectify.soft.caveat.line':
    '软性技法未经验证。它们只按“符合的规则数”为时间窗排序，不剔除任何时间窗，计数也不是概率。',
  'rectify.soft.caveat.more': '更多局限',
  'rectify.soft.caveat.test':
    '已找到的、对这类推运技法的唯一公开检验未经同行评审，其结果是这些技法并不比随机更好。',
  'rectify.soft.caveat.fit':
    '容许度较宽，一个事件可对上多条规则，所以一份事件清单可以被凑合到许多个时间。下面的平移副本给出同样的规则在附近时间符合的频率。',
  'rectify.soft.caveat.counts':
    '计数在各技法与各变体上相加，所以比较时间窗用的是“符合数占尝试数的比例”，而不是总和。',

  // 使用中的规则：每条都标明所属的包与出处（SoftPanel）。
  'rectify.soft.rules.title': '使用中的规则',
  'rectify.soft.rules.line': '规则来自包“{pack}”。技法未经验证。',
  'rectify.soft.rules.count': '{n} 条规则',
  'rectify.soft.rules.source': '出处',
  'rectify.soft.rules.sourceOf': '{name}的出处',

  // 此处无法运行的技法及其原因。
  'rectify.soft.avail.title': '此处无法运行的技法',
  'rectify.soft.avail.row': '{name}：{reason}它需要{need}。',
  'rectify.soft.reason.server_disabled_by_operator':
    '本服务器的运营者已关闭服务器计算，此处也没有其他运行环境提供它。',
  'rectify.soft.reason.server_disabled_by_person':
    '设置中已关闭服务器计算，此处也没有其他运行环境提供它。',
  'rectify.soft.reason.no_runner_provides': '此处可用的运行环境都不提供它。',
  'rectify.soft.cap.pillars': '四柱计算器',
  'rectify.soft.cap.sun': '日出日落计算器',
  'rectify.soft.cap.angles': '轴点计算器',
  'rectify.soft.cap.civilTime': '民用时间数据',
  'rectify.soft.cap.ziwei': '紫微排盘计算器',
  'rectify.soft.cap.astronomy': 'astronomy-engine 星历',
  'rectify.soft.cap.swiss': '瑞士星历（只有服务器才有）',

  // 超出上限的星盘。
  'rectify.soft.charts.skipped':
    '时间窗太多，无法逐一排盘：请先回答更多问题。紫微盘已达上限 {max} 张，有 {skipped} 张未能生成。需要它的时间窗或平移副本，这一项不计数。',

  // 还没有内容可显示时的状态。
  'rectify.soft.state.off': '这个案例没有开启软性技法。',
  'rectify.soft.state.noneChosen': '没有勾选任何技法，因此没有计数。',
  'rectify.soft.state.noWindows': '没有剩下可计数的时间窗。',
  'rectify.soft.state.notRun': '尚无计数：这些时间窗还没有运行软性阶段。',
  'rectify.soft.state.nothing':
    '没有任何计数。原因是没有给出带日期的人生事件，或所勾选的技法在此处都无法运行。',

  // 时间窗，按“符合数占尝试数”的比例排序。
  'rectify.soft.windows.title': '各时间窗的支持',
  'rectify.soft.windows.lead':
    '时间窗按“符合的规则数占尝试数”的比例排列。这只是排序，没有剔除任何时间窗。',
  'rectify.soft.windows.partial': '共 {total} 个时间窗，只对前 {listed} 个做了计数。',
  'rectify.soft.windows.range': '{from} 至 {to}',
  'rectify.soft.windows.more': '另有 {n} 个其他变体的钟表时间',
  'rectify.soft.windows.held': '符合的规则：{held} / {tried}（已尝试）',
  'rectify.soft.windows.noneTried': '这个时间窗没有可尝试的规则。',
  'rectify.soft.windows.shown': '共 {total} 个有计数的时间窗，当前列出 {shown} 个。',
  'rectify.soft.windows.showAll': '列出全部 {total} 个',
  'rectify.soft.windows.showFewer': '只列出前 {shown} 个',

  // 对照：同样的规则用在两侧平移的时间窗上。
  'rectify.soft.control.summary':
    '这个时间窗的平移副本：同样的规则在 {counted} 个副本中有 {asOften} 个符合得一样多或更多。',
  'rectify.soft.control.none': '这个时间窗没有可计数的平移副本。',
  'rectify.soft.control.detail': '各平移副本的计数',
  'rectify.soft.control.shift': '平移',
  'rectify.soft.control.held': '符合 / 尝试',
  'rectify.soft.control.earlier': '提前 {n} 分钟',
  'rectify.soft.control.later': '推后 {n} 分钟',
  'rectify.soft.control.heldOf': '{held} / {tried}',

  // 留出检验：去掉两个事件，位居前列的情况有没有变。
  'rectify.soft.holdout.label': '留出检验',
  'rectify.soft.holdout.stable': '去掉任意两个事件，这个时间窗是否位居前列都没有变。',
  'rectify.soft.holdout.unstable': '去掉某两个事件后，这个时间窗是否位居前列发生了变化。',
  'rectify.soft.holdout.unknown': '未检验：带日期的事件或有计数的时间窗太少，无法去掉两个。',
} satisfies Catalog<typeof en>;
