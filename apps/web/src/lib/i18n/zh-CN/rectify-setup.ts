import type { Catalog } from '../catalog-types.js';
import type en from '../en/rectify-setup.js';

export default {
  'rectify.setup.title': '设置',
  'rectify.setup.lead':
    '本页所有项目都是可选的。每一项都会改变搜索的范围，系统不会替你查询任何东西。',
  'rectify.setup.loadFailed': '无法加载这个案例。',

  'rectify.setup.range.title': '日期范围',
  'rectify.setup.range.lead':
    '要搜索的日期。没有范围时，搜索没有边界；候选页会提供这里测算过的整个范围，即 {from} 至 {to}。',
  'rectify.setup.range.calendar': '范围的输入方式',
  'rectify.setup.range.solar': '公历日期',
  'rectify.setup.range.lunar': '农历日期',
  'rectify.setup.range.from': '起',
  'rectify.setup.range.to': '止',
  'rectify.setup.range.start': '范围的起点',
  'rectify.setup.range.end': '范围的终点',
  'rectify.setup.range.lunarYear': '农历年',
  'rectify.setup.range.lunarYearHint': '{from} 至 {to}',
  'rectify.setup.range.lunarYearBad': '请输入 {from} 至 {to} 之间的整数年份。',
  'rectify.setup.range.lunarMonth': '月',
  'rectify.setup.range.lunarDay': '日',
  'rectify.setup.range.leap': '闰月',
  'rectify.setup.range.solarIs': '公历日期：{date}',
  'rectify.setup.range.checking': '正在换算…',
  'rectify.setup.range.missing': '农历中没有这一天。',
  'rectify.setup.range.failed': '无法换算这个日期。请修改后重试。',
  'rectify.setup.range.outside': '日期必须在 {from} 至 {to} 之间。',
  'rectify.setup.range.order': '终点不能早于起点。',
  'rectify.setup.range.whole': '使用整个范围，{from} 至 {to}',
  'rectify.setup.range.clear': '移除范围',
  'rectify.setup.range.none': '尚未设置范围。',
  'rectify.setup.range.inUse': '搜索 {from} 至 {to}（公历）：共 {days} 天，约 {years} 年。',
  'rectify.setup.range.over20':
    '这个范围超过 {years} 年。范围越长，搜索越久；运行之前会先显示时间估计。',
  'rectify.setup.range.over60':
    '这个范围超过 {years} 年。四柱大约每 60 年重复一次，同一组四柱可能对应两个不同的日子。这样长的搜索，无论估计多少，运行前都会请你再确认一次。',

  'rectify.setup.places.title': '出生地',
  'rectify.setup.places.lead':
    '最多 {n} 个可能的出生地。由你自己输入，不会根据名称去查询。出生地只影响与日出日落、命盘角度有关的回答，以及地方平太阳时。',
  'rectify.setup.places.none':
    '尚未设置出生地。此时钟表时间按 UTC+8 处理，与日出日落、命盘角度有关的问题不会出现。',
  'rectify.setup.places.item': '出生地 {n}',
  'rectify.setup.places.name': '名称',
  'rectify.setup.places.lat': '纬度',
  'rectify.setup.places.latHint': '单位为度，北纬为正。',
  'rectify.setup.places.lon': '经度',
  'rectify.setup.places.lonHint': '单位为度，东经为正。',
  'rectify.setup.places.tz': '时区',
  'rectify.setup.places.tzHint': '当时该地所用的时区。',
  'rectify.setup.places.add': '添加出生地',
  'rectify.setup.places.remove': '移除出生地 {n}',
  'rectify.setup.places.removeShort': '移除',
  'rectify.setup.places.max': '一个案例最多只能有 {n} 个出生地。',
  'rectify.setup.places.pending': '尚未保存。每个出生地都填好纬度、经度和时区后，才会一起保存。',
  'rectify.setup.places.errLat': '请输入 -90 到 90 之间的数字。',
  'rectify.setup.places.errLon': '请输入 -180 到 180 之间的数字。',
  'rectify.setup.places.errTz': '请从列表中选择一个时区。',

  'rectify.setup.gender.title': '性别',
  'rectify.setup.gender.female': '女',
  'rectify.setup.gender.male': '男',
  'rectify.setup.gender.unknown': '不确定',
  'rectify.setup.gender.hint': '它只影响四柱中的起运一步。不确定时，两种都会尝试。',

  'rectify.setup.civil.title': '要尝试的钟表规则',
  'rectify.setup.civil.lead':
    '过去人们看的钟表，可能与今天的时区数据不一致。你勾选的每一种规则都会被搜索，每个时间窗都会注明它采用的是哪一种。',
  'rectify.setup.civil.tz': '该地在那一天适用的时区规则',
  'rectify.setup.civil.lmt': '地方平太阳时（经度 × 4 分钟）',
  'rectify.setup.civil.lmtNeedsPlace': '这需要出生地。设置出生地之前，它不会参与搜索。',
  'rectify.setup.civil.minutes': '固定偏移 {n}，UTC 以东的分钟数',
  'rectify.setup.civil.minutesHint': '即 {utc}。',
  'rectify.setup.civil.errMinutes': '请输入 -840 到 840 之间的整数。',
  'rectify.setup.civil.addOffset': '添加固定偏移',
  'rectify.setup.civil.removeOffset': '移除固定偏移 {n}',
  'rectify.setup.civil.removeShort': '移除',
  'rectify.setup.civil.last': '至少要保留勾选一种规则。',

  'rectify.setup.schools.title': '要尝试的排盘约定',
  'rectify.setup.schools.lead':
    '各流派在四柱的几个细节上并不一致。你勾选的每一种约定都会被搜索，每个时间窗都会注明符合哪一种。',
  'rectify.setup.schools.zi.next': '晚子时（23:00 至 24:00）算次日',
  'rectify.setup.schools.zi.same': '晚子时算当日',
  'rectify.setup.schools.solar.true': '用真太阳时',
  'rectify.setup.schools.solar.clock': '用钟表时间',
  'rectify.setup.schools.year.lichun': '以立春换年',
  'rectify.setup.schools.year.newYear': '以正月初一换年',
  'rectify.setup.schools.conventions': '{zi}；{solar}；{year}',
  'rectify.setup.schools.custom': '设在这个案例上，不来自规则包',
  'rectify.setup.schools.noPack':
    '没有安装反推规则包，因此没有预设可选。下面列出这个案例已设置的约定。',
  'rectify.setup.schools.packFailed':
    '无法加载规则包，因此不显示其预设。下面列出这个案例已设置的约定。',
  'rectify.setup.schools.last': '至少要保留勾选一种约定。',
  'rectify.setup.schools.max': '最多 {n} 种约定。',
  'rectify.setup.schools.source': '预设来自规则包「{name}」。',

  'rectify.setup.runner.title': '搜索在哪里运行',
  'rectify.setup.runner.label': '顺序',
  'rectify.setup.runner.hint':
    '会用第一个能完成工作的位置。只有服务器能做的部分，在服务器关闭时会列为不可用。',
  'rectify.setup.runner.browser-server': '先用本浏览器，再用服务器',
  'rectify.setup.runner.server-browser': '先用服务器，再用本浏览器',
  'rectify.setup.runner.browser': '只用本浏览器',
  'rectify.setup.runner.server': '只用服务器',
  'rectify.setup.runner.offOperator': '本服务器的运营者已关闭服务器计算。',
  'rectify.setup.runner.offPerson': '你已在设置中关闭服务器计算。',
} satisfies Catalog<typeof en>;
