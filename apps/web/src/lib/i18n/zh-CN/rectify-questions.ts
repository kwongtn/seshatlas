import type { Catalog } from '../catalog-types.js';
import type en from '../en/rectify-questions.js';

export default {
  'rectify.q.title': '问题',
  'rectify.q.lead':
    '一次一个问题，先问最能缩小搜索范围的那一个。所有问题都是可选的。“跳过”“不知道”“不想说”对搜索的效果相同：这个问题不参与搜索。',
  'rectify.q.loadFailed': '无法打开这个案例。',
  'rectify.q.noPack':
    '尚未安装反推出生时间的问题包，因此没有问题。问题包在“设置”的“方法包”中选择。',
  'rectify.q.working': '正在计算下一个问题……',
  'rectify.q.engineless': '搜索暂时没有给出建议，问题按问题包的顺序排列。回答照样保存。',
  'rectify.q.earlier': '这些建议来自之前的回答，下一次搜索后更新。',
  'rectify.q.count': '{n, plural, other {当前建议 # 个问题}}',
  'rectify.q.none':
    '当前没有建议的问题。剩下的问题要么几乎不能缩小搜索范围，要么需要尚未设置的内容。',
  'rectify.q.trimmed': '日期范围缩小后，还有更多问题可问。',
  'rectify.q.others': '当前建议的其他问题',
  'rectify.q.records.title': '可以确定时间的记录',
  'rectify.q.records.lead':
    '如果存在出生的书面记录，可以把记录上写的内容填在这里，并注明精确程度。',
  'rectify.q.haveRecord': '我有证件或记录',

  'rectify.q.category':
    '{id, select, documents {记录} date {日期} time_of_day {时间} place {地点} chart_facts {命盘信息} circumstances {出生时的情形} family {家人} events {事件} personality {性格} other {{id}}}',
  'rectify.q.why.title': '为什么问这个',
  'rectify.q.gain': '当前可行时间：{from}。回答之后的预期：约 {to}。',
  'rectify.q.measure':
    '{windows, plural, other {# 个时间窗}}、{days, plural, other {# 天}}、每天 {hours} 小时',
  'rectify.q.more': '关于这个问题',
  'rectify.q.kind': '已知的是什么',
  'rectify.q.kindName':
    '{id, select, date_range {日期范围} year_range {年份范围} age_now {现在的年龄} other {{id}}}',
  'rectify.q.choose': '请选择……',
  'rectify.q.precisionLabel': '精确到什么程度',
  'rectify.q.precision':
    '{id, select, exact {精确到分钟} 5min {5 分钟以内} 15min {15 分钟以内} 60min {1 小时以内} day {精确到日} month {精确到月} year {精确到年} other {{id}}}',
  'rectify.q.confidenceLabel': '这个回答有多确定',
  'rectify.q.confidence':
    '{id, select, certain {确定} think_so {我想是这样} guess {猜的} other {{id}}}',
  'rectify.q.confidenceHint':
    '“确定”只保留所填的值及其取整范围。“我想是这样”保留更宽的余量。“猜的”只用于排序，不排除任何时间。',
  'rectify.q.invalid': '这个回答不完整，或超出了允许的取值。请检查上面的各项。',
  'rectify.q.save': '保存回答',
  'rectify.q.leave.skipped': '跳过',
  'rectify.q.leave.unknown': '不知道',
  'rectify.q.leave.declined': '不想说',
  'rectify.q.leaveHint':
    '三者对搜索的效果相同：这个问题不参与搜索。所选的状态保存在案例里，可在“复核”中修改。',

  'rectify.q.field.choice': '回答',
  'rectify.q.field.ganzhi': '天干地支',
  'rectify.q.field.branches': '可能的时辰',
  'rectify.q.field.branch': '生肖（年支）',
  'rectify.q.field.sign': '星座',
  'rectify.q.field.weekday': '星期',
  'rectify.q.field.lunarYear': '农历年',
  'rectify.q.field.lunarMonth': '农历月',
  'rectify.q.field.lunarDay': '农历日',
  'rectify.q.field.leap': '闰月',
  'rectify.q.field.years': '岁',
  'rectify.q.field.months': '个月',
  'rectify.q.field.days': '天',
  'rectify.q.field.clockFrom': '钟表时间',
  'rectify.q.field.clockTo': '至',
  'rectify.q.field.dateFrom': '起',
  'rectify.q.field.dateTo': '止',
  'rectify.q.field.yearFrom': '起始年',
  'rectify.q.field.yearTo': '终止年',
  'rectify.q.field.age': '现在的年龄（岁）',
  'rectify.q.field.eventKind': '事件类别',
  'rectify.q.field.eventYear': '年',
  'rectify.q.field.eventMonth': '月',
  'rectify.q.field.eventDay': '日',
  'rectify.q.field.note': '备注',
  'rectify.q.field.text': '文字',
  'rectify.q.option':
    '{id, select, dark {外面是暗的} light {外面是亮的} dawn_or_dusk {黎明或黄昏} other {{id}}}',
  'rectify.q.eventKind':
    '{id, select, marriage {结婚} divorce {离婚} child_birth {子女出生} bereavement {丧亲} relocation {迁居} education {求学} career_start {开始工作} career_change {更换工作} illness_or_accident {疾病或意外} windfall_or_loss {意外之财或损失} other {{id}}}',
  'rectify.q.sign':
    '{id, select, aries {白羊座} taurus {金牛座} gemini {双子座} cancer {巨蟹座} leo {狮子座} virgo {处女座} libra {天秤座} scorpio {天蝎座} sagittarius {射手座} capricorn {摩羯座} aquarius {水瓶座} pisces {双鱼座} other {{id}}}',
  'rectify.q.animal':
    '{id, select, rat {鼠} ox {牛} tiger {虎} rabbit {兔} dragon {龙} snake {蛇} horse {马} goat {羊} monkey {猴} rooster {鸡} dog {狗} pig {猪} other {{id}}}',

  'rectify.q.low.title': '还缺什么',
  'rectify.q.low.ok': '目前的回答已经给出了可以搜索的范围。',
  'rectify.q.low.nothing': '目前没有任何内容缩小搜索范围，所以没有可计算的可行时间。',
  'rectify.q.low.time_axis_only':
    '目前只限定了一天中的时间，约 {hours} 小时（共 24 小时）。没有限定日期，所以不列出时间窗。',
  'rectify.q.low.date_axis_only': '目前只限定了日期，而且不是一个范围。不列出时间窗。',
  'rectify.q.low.no_range': '目前的回答需要一个日期范围才能搜索，而范围尚未设置。不列出时间窗。',
  'rectify.q.low.missingLabel': '尚未设置',
  'rectify.q.low.missing.range': '日期范围',
  'rectify.q.low.missing.place': '出生地',
  'rectify.q.low.missing.gender': '性别',
  'rectify.q.low.bounding': '回答下面任何一个问题，就能给搜索划出边界：',
  'rectify.q.low.setup': '到“设置”中设定日期范围',
} satisfies Catalog<typeof en>;
