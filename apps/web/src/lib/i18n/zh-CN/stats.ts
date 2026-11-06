import type { Catalog } from '../catalog-types.js';
import type en from '../en/stats.js';

export default {
  'stats.title': '统计',
  'stats.lead': '你所记录内容的计数：抽到的牌、占卜的时间，以及你对解读的评价。',
  'stats.updating': '正在更新…',

  // Shared vocabulary
  'stats.method': '{method, select, tarot {塔罗} lenormand {雷诺曼} other {{method}}}',
  'stats.role':
    '{role, select, position {牌阵位置的牌} jumper {跳出的牌} clarifier {补充牌} significator {指示牌} extra {额外的牌} other {{role}}}',
  'stats.granularity': '{granularity, select, iso_week {ISO 周} other {月}}',
  'stats.element': '{element, select, fire {火} water {水} air {风} earth {土} other {{element}}}',
  'stats.moon':
    '{phase, select, new {新月} waxing_crescent {蛾眉月} first_quarter {上弦月} waxing_gibbous {盈凸月} full {满月} waning_gibbous {亏凸月} last_quarter {下弦月} waning_crescent {残月} other {{phase}}}',

  // Filters
  'stats.filter.title': '筛选统计',
  'stats.filter.method': '占卜方式',
  'stats.filter.roles': '计入的牌',
  'stats.filter.rolesHint': '默认只计入牌阵位置上的牌。也可以加入其他种类的牌。',
  'stats.filter.rolesRequired': '请至少选择一种牌。',
  'stats.filter.granularity': '类别与标签按',
  'stats.filter.querentHint':
    '选择“我自己”或“未具名的人”，也可以按名称或别名搜索你记录的人和事物。留空则统计所有占卜。',
  'stats.filter.querentChosen': '已选：为谁而问',
  'stats.filter.apply': '显示统计',
  'stats.chip.querent': '为{name}而问',
  'stats.chip.roles': '计入：{roles}',

  // States
  'stats.empty.title': '还没有符合条件的占卜',
  'stats.empty.body': '记录一次占卜后，它的牌会在这里计数。',
  'stats.empty.bodyFiltered': '放宽或清除筛选条件，以计入更多占卜。',
  'stats.small':
    '{count, plural, other {只有 # 次占卜符合条件。}}数量这么少时，多一次占卜就可能大幅改变结果。',

  // Charts and tables
  'stats.chart.bars': '{title}。最多：{list}。',
  'stats.chart.columns': '{title}：{count, plural, other {# 个时段}}，最多的是{peak}，共 {value}。',
  'stats.chart.empty': '这个范围内没有可显示的内容。',
  'stats.table.show': '以表格显示',
  'stats.showAll': '显示全部 {count} 项',
  'stats.showFewer': '收起',
  'stats.col.card': '牌',
  'stats.col.count': '次数',
  'stats.col.share': '占比',
  'stats.col.expected': '期望值',
  'stats.col.ratio': '与期望值之比',
  'stats.col.p': 'p 值',
  'stats.col.n': '样本量 (n)',
  'stats.col.orientation': '正逆位',
  'stats.col.group': '分组',
  'stats.col.readings': '占卜次数',
  'stats.col.period': '时段',
  'stats.col.total': '合计',
  'stats.col.interpretations': '解读',
  'stats.col.rated': '已评分',
  'stats.col.followups': '后续记录',

  // Overview
  'stats.overview.title': '概览',
  'stats.overview.lead': '这次筛选涵盖的范围。',
  'stats.overview.sample': '计入：{roles}',
  'stats.overview.readings': '占卜',
  'stats.overview.placements': '计入的牌',
  'stats.overview.span': '有占卜的月份',
  'stats.overview.accepted': '已采纳的解读',

  // Card frequency
  'stats.freq.title': '牌的出现次数',
  'stats.freq.lead': '每张牌出现的次数，旁边是整副牌平均分布时应有的次数，作为参照。',
  'stats.freq.sample': '{pools, plural, other {# 个牌池}}中{n, plural, other {共计入 # 张牌}}',
  'stats.freq.pool': '{method} · {decks} · {size, plural, other {# 张}}',
  'stats.freq.poolSample': 'n = {n} · {size} 张中出现过 {seen} 张 · 每张期望 {expected} 次',
  'stats.freq.expected': '若每张牌机会均等，期望次数：{expected}',
  'stats.freq.chart': '每张牌出现的次数，{pool}',
  'stats.freq.none': '这个范围内没有计入任何牌。',

  // Recurring cards
  'stats.recurring.title': '反复出现的牌（经验法则）',
  'stats.recurring.lead':
    '出现次数明显多于平均分布的牌。这是关于你的记录的经验法则，并非某种讯息。',
  'stats.recurring.ruleLabel': '规则：',
  'stats.recurring.rule': '至少出现 2 次，至少是期望次数的两倍，且双侧二项检验的 p 值低于 0.05。',
  'stats.recurring.poolSample': '本牌池 n = {n} 张 · 每张期望 {expected} 次',
  'stats.recurring.none': '本牌池中没有牌符合这条规则。',
  'stats.recurring.table': '反复出现的牌，{pool}',
  'stats.caveat':
    '{caveat, select, multiple_comparisons {同时检验了很多张牌：检验的牌一多，大约每 20 张就有 1 张可能纯属偶然通过。} small_sample {样本较小：n = {n} 小于整副牌（{size} 张），出现一次的分量就很重。} other {{caveat}}}',

  // Orientation
  'stats.orient.title': '正逆位',
  'stats.orient.lead': '记录时每副牌的牌面朝向。',
  'stats.orient.sample': 'n = {n} 张',
  'stats.orient.chart': '牌的朝向，{deck}',

  // Tarot balance
  'stats.balance.title': '牌组与元素分布',
  'stats.balance.lead': '塔罗牌按大小阿卡那、牌组和元素统计。牌组与元素的占比以小阿卡那为基数。',
  'stats.balance.sample': 'n = {n} 张塔罗牌，其中小阿卡那 {minors} 张',
  'stats.balance.none': '这个范围内没有塔罗牌。',
  'stats.balance.unknown': '{count, plural, other {# 张牌}}无法归类（缺少牌的资料）。',
  'stats.balance.part':
    '{part, select, arcana {大阿卡那、小阿卡那与宫廷牌} suits {牌组} other {元素}}',
  'stats.balance.majors': '大阿卡那',
  'stats.balance.minors': '小阿卡那',
  'stats.balance.courts': '宫廷牌（属于小阿卡那）',

  // Time
  'stats.time.title': '占卜的时间分布',
  'stats.time.lead': '你在什么时候占卜，按每次占卜自己的时区。',
  'stats.time.sample': 'n = {n} 次占卜',
  'stats.time.views': '按以下方式计数',
  'stats.time.view':
    '{view, select, iso_week {ISO 周} month {月} lunar {农历月} moon {月相} other {星期}}',
  'stats.time.chart':
    '{view, select, iso_week {每个 ISO 周的占卜次数} month {每月的占卜次数} lunar {每个农历月的占卜次数} moon {每种月相的占卜次数} other {每个星期几的占卜次数}}',
  'stats.time.gaps': '没有占卜的时段显示为空白。',
  'stats.time.lunarNote': '有占卜的农历月份；“闰”表示闰月。',
  'stats.time.week': '{year} 年第 {week} 周',
  'stats.time.lunarLabel': '{year}年{name}',

  // Categories and tags
  'stats.trends.title': '问题类别与标签的时间分布',
  'stats.trends.lead':
    '每个问题类别和每个标签的占卜次数，{granularity, select, iso_week {按 ISO 周} other {按月}}。',
  'stats.trends.part': '{part, select, categories {问题类别} other {标签}}',
  'stats.trends.table':
    '{part, select, categories {每个问题类别的占卜次数} other {每个标签的占卜次数}}，{granularity, select, iso_week {按 ISO 周} other {按月}}',
  'stats.trends.noCategory': '未分类',
  'stats.trends.none': '这里还没有记录。',

  // Interpretation quality
  'stats.quality.title': '解读质量',
  'stats.quality.lead': '你对已采纳解读的评分和后续结果，按作者和模板分组。',
  'stats.quality.judgement': '评分和结果是你自己的判断，并不衡量占卜的真实性。',
  'stats.quality.sample': '{count, plural, other {# 条已采纳的解读}}',
  'stats.quality.by': '{by, select, author {按服务商与模型} other {按模板版本}}',
  'stats.quality.human': '你（亲手撰写）',
  'stats.quality.noTemplate': '未使用模板',
  'stats.quality.groupSample':
    '{interpretations, plural, other {# 条解读}} · 已评分 {rated} 条 · {followups, plural, other {# 条后续记录}}',
  'stats.quality.ratings': '你的评分',
  'stats.quality.outcomes': '后续结果',
  'stats.quality.rating': '{rating} 分',
  'stats.quality.ratingsOf': '你的评分，{group}',
  'stats.quality.outcomesOf': '后续结果，{group}',
  'stats.quality.noRatings': '尚未评分。',
  'stats.quality.noOutcomes': '还没有后续记录。',
  'stats.quality.none': '这个范围内没有已采纳的解读。',

  // Lenormand
  'stats.len.title': '雷诺曼',
  'stats.len.lead': '方阵牌阵中相邻的牌，以及每个宫位上的牌。',
  'stats.len.sample': '{count, plural, other {# 次方阵占卜}}',
  'stats.len.part': '{part, select, pairs {相邻的牌对} other {宫位中的牌}}',
  'stats.len.pair': '{a} + {b}',
  'stats.len.house': '{card}，第 {house} 宫',
} satisfies Catalog<typeof en>;
