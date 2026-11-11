import type { Catalog } from '../catalog-types.js';
import type en from '../en/rectify-compare.js';

export default {
  'rectify.compare.title': '比较时间窗',
  'rectify.compare.lead':
    '每个时间窗按一个出生时间来排盘：取它正中间的那一分钟，作为近似出生时间。时间窗是一段可能的时间，所以正中间只是排盘的位置。排盘不保存任何东西。',
  'rectify.compare.settings':
    '星盘按星盘设置（流派、宫制）排出。搜索用的是这个案例的流派，所以星盘可能与搜索试过的某个流派不同。',
  'rectify.compare.empty': '请选择两到三个时间窗来比较。',
  'rectify.compare.capped': '只比较前 {max} 个时间窗。',
  'rectify.compare.loading': '正在为时间窗排盘…',
  'rectify.compare.done': '时间窗的星盘已排好。',
  'rectify.compare.na': '无法取得',
  'rectify.compare.retry': '重试',

  'rectify.compare.window': '时间窗 {n}',
  'rectify.compare.range': '{from} 至 {to}',

  'rectify.compare.drawn.title': '排盘所用的出生时间',
  'rectify.compare.drawn.when': '日期与时间',
  'rectify.compare.drawn.tz': '时区',
  'rectify.compare.drawn.place': '地点',
  'rectify.compare.drawn.noPlace': '无',
  'rectify.compare.drawn.gender': '性别',
  'rectify.compare.gender.female': '女',
  'rectify.compare.gender.male': '男',
  'rectify.compare.noZone':
    '这个时间窗只符合一种没有标准时区名称的时钟（地方平太阳时），所以无法排盘。',

  'rectify.compare.pillars.title': '四柱',
  'rectify.compare.pillars.none': '没有时柱',
  'rectify.compare.ziwei.title': '紫微命盘摘要',
  'rectify.compare.ziwei.life': '命宫',
  'rectify.compare.ziwei.body': '身宫',
  'rectify.compare.ziwei.palace': '{name}，{branch}：{stars}',
  'rectify.compare.ziwei.noStars': '无主星',
  'rectify.compare.angles.title': '时间窗两端的上升点与天顶',
  'rectify.compare.angles.ascStart': '起点的上升',
  'rectify.compare.angles.ascEnd': '终点的上升（不含）',
  'rectify.compare.angles.mcStart': '起点的天顶',
  'rectify.compare.angles.mcEnd': '终点的天顶（不含）',
  'rectify.compare.angles.note':
    '回归黄道经度，与搜索所读的相同。星盘图用的是星盘设置，所以若设置为恒星黄道，图中的数字不同。',
  'rectify.compare.angles.noPlace': '这些需要一个地点。请在设置步骤中添加。',
  'rectify.compare.angles.polar': '在这个纬度没有定义',

  'rectify.compare.fail.title': '无法排出的星盘',
  'rectify.compare.fail.row': '{chart}，{window}：{reason}',
  'rectify.compare.chart.bazi': '八字',
  'rectify.compare.chart.ziwei': '紫微',
  'rectify.compare.chart.western': '西方',
  'rectify.compare.fail.offline': '无法连接到服务器。',
  'rectify.compare.fail.rate_limited': '服务器要求等待 {n} 秒。',
  'rectify.compare.fail.typed': '服务器拒绝了这些数值（{code}）。',
  'rectify.compare.fail.server': '服务器无法回答（{status}）。',
  'rectify.compare.fail.chart': '天象数据已返回，但无法据此排出星盘。',

  'rectify.compare.pictures.title': '星盘图',
  'rectify.compare.pictures.ziwei': '时间窗 {n} 的紫微命盘',
  'rectify.compare.pictures.western': '时间窗 {n} 的西方星盘',

  'rectify.compare.learn.title': '在“学习”部分有说明',
  'rectify.compare.learn.bazi': '八字实验室',
  'rectify.compare.learn.ziwei': '紫微实验室',
  'rectify.compare.learn.western': '西方星盘实验室',
} satisfies Catalog<typeof en>;
