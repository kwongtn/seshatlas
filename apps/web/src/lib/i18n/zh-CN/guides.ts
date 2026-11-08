import type { Catalog } from '../catalog-types.js';
import type en from '../en/guides.js';

export default {
  'help.from.guide': '指南“{name}”',
  'help.glossary': '术语表',

  'glossary.title': '术语表',
  'glossary.lead':
    '各个传统的用语，按你已安装的指南来解释。指南只说明一个词在其传统中的含义，不解读你的牌。',
  'glossary.back': '牌组与牌阵',
  'glossary.filter': '筛选术语表',
  'glossary.filterHint': '可匹配术语、别名和解释。',
  'glossary.count': '{count, plural, =0 {没有术语} other {显示 # 个术语}}',
  'glossary.clear': '清除筛选',
  'glossary.noMatch.title': '没有与“{query}”匹配的术语',
  'glossary.noMatch.body': '换一个更短的词试试，或清除筛选以查看全部术语。',
  'glossary.empty.title': '尚未安装指南',
  'glossary.empty.body':
    '指南是一种卡包，用来解释某个传统的用语，例如塔罗或易经，并注明出处。它只解释词语，从不解读你的牌。请在“设置”的“卡包”中导入，术语就会出现在这里。',
  'glossary.empty.action': '打开“设置”中的“卡包”',
  'glossary.alsoCalled': '又称：',
  'glossary.see': '另见：',
  'glossary.sources': '出处',
  'glossary.from': '来源：指南“{name}”。',
  'glossary.footer': '这里只解释词语，不解读你的牌。',
  'glossary.review.draft': '草稿，尚未审核',
  'glossary.review.reviewed': '审核人：{name}',

  'background.title': '背景',
  'background.lead.cards': '历史与出处，不是对你的牌的解读。',
  'background.lead.chart': '历史与出处，不是对你的命盘的解读。',
  'background.position': '位置：{name}',
  'background.kind.history': '历史',
  'background.kind.provenance': '来历',
  'background.kind.culture': '文化',
  'background.kind.iconography': '图像',
  'background.kind.etymology': '词源',
  'background.kind.method': '方法',
  'background.certainty.documented': '文献确凿',
  'background.certainty.traditional': '传统说法',
  'background.certainty.disputed': '有争议',
  'background.certainty.unknown': '来源不明',
  'background.accessed': '查阅于 {date}',
  'background.quote': '引文（许可：{license}）',
} satisfies Catalog<typeof en>;
