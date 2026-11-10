import type { Catalog } from '../catalog-types.js';
import type en from '../en/learn.js';

export default {
  'learn.slider.label': '{name}，单位{unit}，范围 {min} 至 {max}',
  'learn.slider.labelPlain': '{name}，范围 {min} 至 {max}',
  'learn.slider.twin': '{name}：输入数值',
  'learn.slider.minus': '将{name}减少 {step}',
  'learn.slider.plus': '将{name}增加 {step}',
  'learn.slider.help':
    '方向键每次改变 {step}。Page Up 和 Page Down 每次改变 {page}。Home 和 End 跳到范围两端。',
  'learn.slider.play': '播放',
  'learn.slider.pause': '暂停',
  'learn.slider.playFor': '播放{name}',
  'learn.slider.pauseFor': '暂停{name}',
  'learn.slider.errorRead': '无法识别。请输入 {min} 至 {max} 之间的值。',
  'learn.slider.errorRange': '请输入 {min} 至 {max} 之间的值。',

  'learn.unit.decade': '十年',
  'learn.unit.year': '年',
  'learn.unit.month': '月',
  'learn.unit.day': '日',
  'learn.unit.shichen': '时辰（2 小时）',
  'learn.unit.slice10m': '10 分钟段（流分）',
  'learn.unit.slice50s': '50 秒段（流秒）',

  'learn.gran.label': '步长',
  'learn.gran.extension': '显示流分和流秒',
  'learn.gran.extensionNote':
    '并非通行做法：这是按类比做出的延伸，没有古典出处。它只演示这条规则如何重复，并不表示它成立或不成立。',
  'learn.gran.unitOff': '{unit}：{reason}',

  'learn.reason.needsFacts': '此视图需要：{facts}。',
  'learn.reason.needsHouseInputs': '宫位与角度需要出生日期、出生时间、出生地点和时区。',
  'learn.reason.needsTime': '需要出生时间。',
  'learn.reason.needsPlaceAndTime': '需要出生地点和出生时间。',
  'learn.reason.zoneNeedsTime': '只有已知出生时间，时区才有意义。',
  'learn.reason.planetsGeocentric': '行星以地球中心为基准测算，所以这里地点不起作用。',
  'learn.reason.birthTimeUnknown':
    '紫微命盘需要出生时辰。不做猜测：请输入出生时间，或选择一个时辰。',
  'learn.reason.baziNoSlices': '八字到时柱为止：本应用没有为它定义更细的层。',
  'learn.fact.date': '出生日期',
  'learn.fact.time': '出生时间',
  'learn.fact.place': '出生地点',
  'learn.fact.zone': '时区',
  'learn.fact.gender': '性别',
  'learn.fact.shichen': '出生时辰',

  'learn.live.group': '场景时钟',
  'learn.live.clock': '场景时间',
  'learn.live.following': '正在跟随时钟',
  'learn.live.manual': '手动设定',
  'learn.live.paused': '已暂停',
  'learn.live.followNow': '跟随当前时间',
  'learn.live.pause': '暂停',
  'learn.live.freeze': '固定此刻',
  'learn.live.freezeHint': '把实时时间变成固定时间，分享的链接就停在此刻。',
  'learn.live.read': '朗读当前状态',

  'learn.motion.reduce': '减少动态效果',
  'learn.motion.hint': '变化立即生效，没有扫动或渐变。此开关优先于系统设置，两个方向都一样。',
} satisfies Catalog<typeof en>;
