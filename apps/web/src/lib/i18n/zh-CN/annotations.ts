import type { Catalog } from '../catalog-types.js';
import type en from '../en/annotations.js';

export default {
  // The panel (AnnotationPanel)
  'annotations.section': '你的用词与笔记',
  'annotations.lead': '可以改名、写一条只有你看得到的笔记，或标记为待复核。牌包本身不会被改动。',
  'annotations.toggle': '修改用词、添加笔记或标记待复核',
  'annotations.toggleFor': '修改用词或标记待复核：{label}',
  'annotations.packWording': '牌包原文：{label}',
  'annotations.language': '语言',
  'annotations.languageHint':
    '{all, select, true {你的用词在所有语言中生效。} other {你用这种语言阅读时，会显示你的用词。}}',
  'annotations.allLanguages': '所有语言',
  'annotations.name': '你的用词',
  'annotations.nameHint': '会代替牌包原文显示。留空则沿用牌包原文。',
  'annotations.note': '你的笔记',
  'annotations.noteHint': '仅你自己可见，只显示在这里和待复核清单中。',
  'annotations.remaining': '还可输入 {count} 个字符',
  'annotations.reviewLabel': '复核',
  'annotations.reviewState':
    '{state, select, needs_review {待复核} approved {已确认} other {不标记}}',
  'annotations.reviewNote': '复核备注',
  'annotations.reviewNoteHint': '说明为什么需要再看一遍（可不填）。',
  'annotations.saved': '已保存。此后会显示你的用词。',
  'annotations.remove': '删除我的用词和笔记',
  'annotations.removed': '已删除，恢复为牌包原文。',
  'annotations.restored': '已恢复。',

  // The badge (ReviewBadge)
  'annotations.badge': '待复核',

  // Names of what can be annotated
  'annotations.kind':
    '{kind, select, card {牌} deck {牌组} spread {牌阵} position {牌位} hexagram {卦} trigram {经卦} method {方法} other {{kind}}}',

  // Method page extras
  'annotations.trigrams': '八卦',
  'annotations.col.own': '你的用词',

  // Review list (Library > Items I flagged for review)
  'annotations.review.title': '我标记为待复核的项目',
  'annotations.review.lead': '你标记为需要再看一遍的用词和笔记。这里的操作不会改动牌包。',
  'annotations.review.back': '返回资料库',
  'annotations.review.pack': '牌包',
  'annotations.review.allPacks': '所有牌包',
  'annotations.review.language': '语言',
  'annotations.review.count': '{count} 项',
  'annotations.review.empty': '没有标记为待复核的项目',
  'annotations.review.emptyBody': '当你把牌、牌组、牌阵或方法标记为待复核后，会出现在这里。',
  'annotations.review.noMatch': '没有符合这些筛选条件的项目。',
  'annotations.review.yourWording': '你的用词：{name}',
  'annotations.review.reviewNote': '复核备注：{note}',
  'annotations.review.note': '笔记：{note}',
  'annotations.review.approve': '标记为已确认',
  'annotations.review.approveFor': '标记为已确认：{label}',
  'annotations.review.approvedStatus': '已标记为确认，它不再出现在这个清单里。',
  'annotations.review.notInstalled': '{ref}（牌包未安装）',

  // Library page
  'annotations.library.link': '我标记为待复核的项目',
  'annotations.library.sentence': '你标记为需要再看一遍的用词和笔记。',
  'annotations.library.count': '{count, plural, =0 {没有标记的项目。} other {已标记 # 项。}}',
} satisfies Catalog<typeof en>;
