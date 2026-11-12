import type { Catalog } from '../catalog-types.js';
import type en from '../en/rectify-candidates.js';

export default {
  'rectify.cand.title': '候选',
  'rectify.cand.lead': '符合所有已给回答的时间段，来自最近一次搜索。它们不按可能性排序。',
  'rectify.cand.loadFailed': '无法加载这个案例。',
  'rectify.cand.none.title': '还没有搜索结果',
  'rectify.cand.none.body':
    '搜索运行后，结果显示在这里。上方的运行面板说明搜索在哪里运行、耗时多少。',
  'rectify.cand.older': '这些时间窗来自更早的回答或设置。选择和采用要等新的一次搜索。',
  'rectify.cand.goQuestions': '前往问题',

  'rectify.cand.windows.title': '剩余的时间窗',
  'rectify.cand.headline': '{n} 个时间窗；最窄 {narrow}，最宽 {wide}。',
  'rectify.cand.empty': '没有时间窗符合所有已给回答。',
  'rectify.cand.trimmed': '列表只含前 {listed} 个，共 {total} 个时间窗；最窄和最宽出自这些。',
  'rectify.cand.dur.d': '{n} 天',
  'rectify.cand.dur.h': '{n} 小时',
  'rectify.cand.dur.m': '{n} 分钟',
  'rectify.cand.dur.s': '{n} 秒',
  'rectify.cand.dur.ms': '{n} 毫秒',

  'rectify.cand.low.title': '搜索还没有边界',
  'rectify.cand.low.missing': '未提供：{list}。',
  'rectify.cand.low.range': '日期范围',
  'rectify.cand.low.place': '地点',
  'rectify.cand.low.gender': '性别',
  'rectify.cand.low.bounding': '能划定边界的回答，由易到难：',
  'rectify.cand.low.setup': '前往设置',

  'rectify.cand.conflicts.title': '互相矛盾的回答',
  'rectify.cand.conflicts.lead':
    '下面每一组回答不可能同时为真。忽略一个回答，是保留它，只在搜索时跳过。',
  'rectify.cand.conflicts.review': '查看全部回答',
  'rectify.cand.conflict.title': '第 {n} 组',
  'rectify.cand.conflict.ignore': '忽略',
  'rectify.cand.conflict.ignoreOf': '忽略这个回答：{answer}',
  'rectify.cand.conflict.useAgain': '重新采用',
  'rectify.cand.conflict.useAgainOf': '重新采用：{answer}',
  'rectify.cand.conflict.ignored': '已忽略',
  'rectify.cand.conflict.causes': '搜索能够检验的原因：{list}。',
  'rectify.cand.cause.memory': '某个凭记忆给出的回答',
  'rectify.cand.cause.civil_time_rule': '钟表时间规则',
  'rectify.cand.cause.school': '某个四柱约定',

  'rectify.cand.list.title': '时间窗',
  'rectify.cand.list.more': '显示更多（已显示 {shown}，共 {total}）',
  'rectify.cand.row.head': '{date}，宽 {width}',
  'rectify.cand.row.selected': '已选择',
  'rectify.cand.row.clocks': '这个时间窗的当地钟表时间',
  'rectify.cand.row.schools': '符合的约定：{names}。',
  'rectify.cand.row.genders': '符合的性别：{names}。',
  'rectify.cand.row.held': '{n} 个回答成立',
  'rectify.cand.row.select': '选择这个时间窗',
  'rectify.cand.row.adopt': '采用这个时间窗',
  'rectify.cand.row.compare': '比较',
  'rectify.cand.civil.tz': '时区规则',
  'rectify.cand.civil.lmt': '地方平时',
  'rectify.cand.civil.offset': '固定偏移 {utc}',
  'rectify.cand.clock': '{from} 至 {to}',
  'rectify.cand.gender.female': '女',
  'rectify.cand.gender.male': '男',

  'rectify.cand.selection.line': '已选择的时间窗：{from} 至 {to}',
  'rectify.cand.selection.clear': '清除选择',
  'rectify.cand.adopted.title': '已采用',

  'rectify.cand.compare.title': '比较时间窗',
  'rectify.cand.compare.pick': '在两个或三个时间窗上勾选“比较”，最多 {max} 个。',

  'rectify.cand.settle.title': '什么能定下来',
  'rectify.cand.settle.lead':
    '找到这些记录，可缩小的可行时间最多。搜索无法替人去找；回答在“问题”步骤填写。',
  'rectify.cand.unused.title': '这次搜索没有用到的回答',
  'rectify.cand.unused.row': '{name}：{reason}需要{need}。',
  'rectify.cand.soft.title': '软证据',

  // 按支持度排序（MRE.6 B3）。成立的规则数除以检验的规则数，不是概率；两种顺序列出同样的时间窗。
  'rectify.cand.sort.label': '时间窗的顺序',
  'rectify.cand.sort.support': '按支持度',
  'rectify.cand.sort.time': '按时间',
  'rectify.cand.support.headline':
    '{n} 个时间窗。支持度最高：{label}，检验 {tried} 条规则，成立 {held} 条；宽度相同、以 20 分钟为步长平移的时间窗，成立数在 {low} 与 {high} 之间。',
  'rectify.cand.support.headlineAlone':
    '{n} 个时间窗。支持度最高：{label}，检验 {tried} 条规则，成立 {held} 条；宽度相同的平移时间窗无法计数。',
  'rectify.cand.support.same':
    '{n} 个时间窗。有计数的 {counted} 个时间窗成立的规则占比相同，所以没有支持度最高的时间窗，按支持度的顺序就是按时间的顺序。',
  'rectify.cand.support.tied': '另有 {n} 个时间窗的占比相同。',
  'rectify.cand.support.heldOf': '{tried} 条中的 {held} 条',
  'rectify.cand.support.above': '高于对照：在全部 {counted} 个平移时间窗中，成立的规则占比都更小。',
  'rectify.cand.support.notAbove':
    '不高于对照：在 {counted} 个平移时间窗中，有 {asOften} 个成立的规则至少一样多。',
  'rectify.cand.support.badge': '支持度最高',
  'rectify.cand.support.held': '成立的规则：检验 {tried} 条，成立 {held} 条',
  'rectify.cand.support.noneTried': '这个时间窗没有检验任何规则。',
  'rectify.cand.support.older': '这些计数是按更早的设置或回答得出的；下次计数后，顺序可能改变。',

  'rectify.cand.rules.title': '这个时间窗的规则',
  'rectify.cand.rules.event': '{label}：{date}',
  'rectify.cand.rules.item': '{technique}，{rule}',
  'rectify.cand.rules.line': '规则包“{pack}”的规则（出处：{source}）：{state}',
  'rectify.cand.rules.held': '成立',
  'rectify.cand.rules.notHeld': '不成立',
  'rectify.cand.rules.some': '在 {tried} 个变体中的 {held} 个成立',
  'rectify.cand.rules.counted': '已计入',
  'rectify.cand.rules.countedNote':
    '这个结果生成时还不列出成立的规则。它只给出这个时间窗的一个计数：检验 {tried} 条，成立 {held} 条，所以每一行都写“已计入”。',
  'rectify.cand.rules.noneTried': '这个时间窗没有检验任何规则，没有可列的行。',

  'rectify.cand.events.none':
    '还没有填写带日期的事件。有了带日期的事件，时间窗才能按支持度排序；支持度是规则包中成立的规则数。',
  'rectify.cand.events.link': '打开人生事件',
  'rectify.cand.events.off':
    '这个案例没有开启软性技法。开启后，带日期的事件可用来按支持度排序时间窗。',
} satisfies Catalog<typeof en>;
