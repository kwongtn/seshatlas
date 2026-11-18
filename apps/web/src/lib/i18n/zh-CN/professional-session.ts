import type { Catalog } from '../catalog-types.js';
import type en from '../en/professional-session.js';

export default {
  'professionalSession.badge': '咨询',

  'professionalSession.kind.label': '记录类型',
  'professionalSession.kind.reading': '占卜',
  'professionalSession.kind.session': '咨询',
  'professionalSession.kind.hint':
    '咨询是你为客户做的一次占卜。它还会记录时长、费用，以及客户可以在报告里读到的摘要。报告以后再从保存好的咨询生成；不会向任何地方发送内容。',

  'professionalSession.fields.legend': '咨询详情',
  'professionalSession.client.label': '客户',
  'professionalSession.client.find': '查找客户',
  'professionalSession.client.findHint': '只列出已标为客户的人。',
  'professionalSession.client.change': '更换客户',
  'professionalSession.client.none': '你还没有添加客户。咨询总是为某位客户而做。',
  'professionalSession.client.add': '添加客户',
  'professionalSession.client.addNote': '你在这里已填的内容会留在本设备上。',
  'professionalSession.client.required': '请选择这次咨询的客户。',
  'professionalSession.client.notClient':
    '这个人没有被标为客户。请选择一位客户，或先在他的页面上把他标为客户。',
  'professionalSession.duration.label': '时长（分钟）',
  'professionalSession.duration.hint': '可选。整数分钟，1 到 1440。',
  'professionalSession.duration.error': '请输入 1 到 1440 的整数分钟，或留空。',
  'professionalSession.mode.label': '进行方式',
  'professionalSession.mode':
    '{mode, select, in_person {当面} online {线上} email {电子邮件} recorded {录制} other {{mode}}}',
  'professionalSession.fee.label': '费用',
  'professionalSession.fee.hint': '可选。你在这里能看到费用；报告只有在你选择包含时才会显示。',
  'professionalSession.fee.error': '请输入不小于 0、最多两位小数的金额，或留空。',
  'professionalSession.currency.label': '币种',
  'professionalSession.currency.hint': '三个字母，例如 EUR 或 MYR。',
  'professionalSession.currency.error': '请使用三个字母的币种代码，例如 EUR。',
  'professionalSession.booking.label': '预约编号或链接',
  'professionalSession.booking.hint':
    '可选。可以是文字，也可以是网页链接，例如你的预约工具。Seshatlas 只负责保存。',
  'professionalSession.summary.label': '给客户的摘要',
  'professionalSession.summary.hint':
    '可选。用你自己的话，按你希望客户读到的方式来写。这位客户的报告会按原样打印这段文字；Seshatlas 不会撰写或修改它。',

  'professionalSession.card.title': '咨询',
  'professionalSession.card.duration': '时长',
  'professionalSession.card.minutes': '{count, plural, other {# 分钟}}',
  'professionalSession.card.mode': '进行方式',
  'professionalSession.card.fee': '费用',
  'professionalSession.card.feeNote': '只有你能看到。报告只有在你选择时才会包含它。',
  'professionalSession.card.booking': '预约编号',
  'professionalSession.card.summary': '报告中会与客户分享',
  'professionalSession.card.summaryEmpty': '还没有写摘要。',
  'professionalSession.card.report': '生成报告',
} satisfies Catalog<typeof en>;
