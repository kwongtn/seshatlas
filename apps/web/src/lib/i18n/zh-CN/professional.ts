import type { Catalog } from '../catalog-types.js';
import type en from '../en/professional.js';

export default {
  'professional.client.title': '客户资料',
  'professional.client.lead':
    '只保存在这个人名下。它们绝不会加入你交给模型的内容、已连接的应用或统计。所有项目都是可选的。',
  'professional.client.contact': '联系方式',
  'professional.client.contactHint':
    '邮箱、电话或地址，最多 500 个字符。用服务器的字段密钥加密保存。清空输入框即可删除。',
  'professional.client.contactLocked': '已锁定：这台服务器没有可用的 SESHATLAS_FIELD_KEY',
  'professional.client.contactLockedHelp':
    '这个人已保存了联系方式，但无法打开。请把 SESHATLAS_FIELD_KEY 设为保存时所用的密钥，然后重启服务器（见 docs/DEPLOY.md 中的“Client contacts and the field key”）。在此之前它保持原样，也不能在这里编辑。',
  'professional.client.contactTooLong': '联系方式最多 500 个字符。',
  'professional.client.keyRequired':
    '要保存联系方式，服务器需要 SESHATLAS_FIELD_KEY（见 docs/DEPLOY.md 中的“Client contacts and the field key”）。没有保存任何内容。清空此框即可保存其余内容。',
  'professional.client.language': '偏好语言',
  'professional.client.languageHint': '语言标签，例如 en、zh-CN 或 ms：用哪种语言与对方交流。',
  'professional.client.languageInvalid': '请使用 en 或 zh-CN 这样的语言标签。',
  'professional.client.intake': '初访记录',
  'professional.client.intakeHint': '起初了解到的情况。最多 5000 个字符。',
  'professional.client.intakeTooLong': '初访记录最多 5000 个字符。',
  'professional.client.referral': '转介来源',
  'professional.client.referralHint': '谁或什么把对方介绍给你。最多 200 个字符。',
  'professional.client.referralTooLong': '转介来源最多 200 个字符。',
  'professional.client.retention': '复查期限（月）',
  'professional.client.retentionHint':
    '最后一次联系之后过多少个月，把对方列入待复查名单，取值 1 到 240。留空表示永不。名单只显示谁到期了，不会替你删除任何内容。',
  'professional.client.retentionRange': '请填写 1 到 240 之间的整数月数，或留空。',

  'professional.client.errRequired': '填写客户资料需要打开“这是客户”。',
  'professional.client.errPresent':
    '这个人的客户资料在别处被添加了。请刷新页面查看，再关闭这个开关。',

  'professional.client.empty': '还没有记录。点“编辑”添加。',
  'professional.client.locked': '已锁定（没有可用的 SESHATLAS_FIELD_KEY）',
  'professional.client.retentionValue': '最后一次联系后 {months} 个月',

  'professional.client.offLead': '专业功能关闭时，客户资料不显示。',
  'professional.client.offLink': '打开“设置 > 专业功能”',

  'professional.client.removeTitle': '删除客户资料？',
  'professional.client.removeLead': '{name}将不再是客户。保存后，作为客户保存的以下内容会被删除：',
  'professional.client.removes':
    '{item, select, contact {联系方式} language {偏好语言} intake {初访记录} referral {转介来源} retention {复查期限} other {}}',
  'professional.client.removeWarn': '此操作无法撤销。对方的其他内容不会改变。',
  'professional.client.removeConfirm': '删除资料并保存',
  'professional.client.removeBack': '返回',

  'professional.consent.version': '同意文本版本',
  'professional.consent.versionHint':
    '对方同意的文本。默认选最新版；如果对方看到的是更早的版本，请改选那一版。',
  'professional.consent.versionOption': '第 {version} 版：{title}',
  'professional.consent.versionOptionLatest': '第 {version} 版（最新）：{title}',
  'professional.consent.read': '查看这一版',
  'professional.consent.noText': '还没有写同意文本。请先写一份，再据此记录对方的同意。',
  'professional.consent.noTextLink': '撰写同意文本',
  'professional.consent.textsFailed': '无法载入同意文本。',
  'professional.consent.textsRetry': '重试',
  'professional.consent.versionRequired': '请选择对方同意的同意文本版本。',
  'professional.consent.channel': '同意的方式',
  'professional.consent.channelHint': '对方是在哪里表态的。',
  'professional.consent.channelChoose': '请选择…',
  'professional.consent.channelRequired': '请选择同意是以什么方式给出的。',
  'professional.consent.channelName':
    '{channel, select, in_person {当面} online {线上} email {邮件} paper {纸质} other {其他}}',
  'professional.consent.changed':
    '自{name}接受第 {from} 版以来，同意文本已更新（现为第 {to} 版）。其同意仍然有效；如果对方应同意新版，请再记录一次。',
  'professional.consent.again': '再次记录同意',
  'professional.consent.historyText': '同意文本第 {version} 版 · {hash}',

  'professional.clients.title': '客户',
  'professional.clients.lead': '你为其做专业解读的人，以及他们的同意情况。',
  'professional.clients.new': '新建客户',
  'professional.clients.results': '客户',
  'professional.clients.count': '{count} 位客户',
  'professional.clients.emptyTitle': '还没有客户',
  'professional.clients.emptyBody': '客户是你为其做专业解读的人。添加后，其同意和资料会放在一起。',
  'professional.clients.textChanged': '同意文本已更新',
  'professional.clients.textChangedMeta': '对方接受的是第 {from} 版；最新是第 {to} 版。',
  'professional.clients.offTitle': '专业功能已关闭',
  'professional.clients.offBody':
    '在设置中打开后，才能保存客户资料和同意文本。在此之前这个列表保持为空。',
  'professional.clients.offLink': '打开“设置 > 专业功能”',
} satisfies Catalog<typeof en>;
