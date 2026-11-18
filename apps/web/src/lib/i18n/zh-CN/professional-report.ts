import type { Catalog } from '../catalog-types.js';
import type en from '../en/professional-report.js';

export default {
  'professionalReport.builder.title': '这次咨询的报告',
  'professionalReport.builder.lead':
    '报告是你在下面所选内容的一份冻结副本，用于打印或存为 PDF 交给客户。里面只有你自己的文字：咨询摘要、你已接受并在这里勾选的解读、你的跟进记录，以及你选的免责声明。应用不会自己添加任何内容。',
  'professionalReport.builder.back': '返回这次占卜',
  'professionalReport.builder.notSession.title': '报告只能用于咨询',
  'professionalReport.builder.notSession.body':
    '报告由与客户的一次咨询生成。这条占卜不是咨询，所以没有可以生成报告的内容。',

  'professionalReport.builder.summary.title': '咨询摘要',
  'professionalReport.builder.summary.hint':
    '客户可以看到的摘要，会按你写的原样打印。要修改它，请在这次咨询里编辑。',
  'professionalReport.builder.summary.empty':
    '这次咨询还没有摘要。只要在下面勾选解读，仍然可以生成报告。',
  'professionalReport.builder.summary.edit': '编辑这次咨询',

  'professionalReport.builder.interp.title': '解读',
  'professionalReport.builder.interp.lead': '这里只列出你已接受的解读。勾选要打印的那几条。',
  'professionalReport.builder.interp.empty':
    '这次咨询没有已接受的解读。解读要先在占卜页面接受，才能打印。',
  'professionalReport.builder.interp.label': '第 {n} 条解读，{author}，{date}',
  'professionalReport.builder.interp.untitled': '（没有文字）',

  'professionalReport.builder.options.title': '报告里还可以包含',
  'professionalReport.builder.followups.label': '包含跟进计划',
  'professionalReport.builder.followups.hint': '会按时间从早到晚打印 {count} 条有文字的跟进记录。',
  'professionalReport.builder.followups.none': '这次咨询还没有带文字的跟进记录。',
  'professionalReport.builder.fee.label': '包含费用',
  'professionalReport.builder.fee.hint': '会打印 {amount}。不勾选就不会出现。',
  'professionalReport.builder.fee.none': '这次咨询没有记录费用。',

  'professionalReport.builder.disclaimers.title': '免责声明',
  'professionalReport.builder.disclaimers.lead':
    '勾选的免责声明会被打印。设置中标为“默认包含在报告中”的会先勾选好。',
  'professionalReport.builder.disclaimers.none': '还没有定义免责声明。报告不一定要有免责声明。',
  'professionalReport.builder.disclaimers.link': '到“设置”的“专业功能”里添加',

  'professionalReport.builder.create': '生成报告',
  'professionalReport.builder.creating': '正在生成报告',
  'professionalReport.builder.blocked': '还没有可打印的内容。请给这次咨询写摘要，或勾选一条解读。',
  'professionalReport.builder.saved':
    '报告会保存为一份冻结副本。你以后可以删除它，这次咨询本身不受影响。',

  'professionalReport.error.nothingSelected':
    '这份报告是空的。请给这次咨询写摘要，或至少勾选一条解读。',
  'professionalReport.error.notAccepted':
    '勾选的解读中有一条已不再是“已接受”。请刷新页面后重新勾选。',
  'professionalReport.error.notSession': '这条占卜不是咨询，所以不能生成报告。',
  'professionalReport.error.clientRequired':
    '这次咨询的客户在回收站里、已不再标为客户，或已被删除。请先恢复或修正这位客户。',
  'professionalReport.error.disclaimerUnknown':
    '有一条免责声明已在设置中被删除。请刷新页面后重新勾选。',

  'professionalReport.list.title': '已生成的报告',
  'professionalReport.list.lead': '每份报告都是冻结副本，不会随咨询或免责声明的修改而改变。',
  'professionalReport.list.empty': '这次咨询还没有生成过报告。',
  'professionalReport.list.made': '生成于 {when}',
  'professionalReport.list.version': '模板版本 {version}',
  'professionalReport.list.open': '打开',
  'professionalReport.list.openLabel': '打开 {when} 生成的报告',
  'professionalReport.list.delete': '删除',
  'professionalReport.list.deleteLabel': '删除 {when} 生成的报告',
  'professionalReport.list.deleteTitle': '删除这份报告？',
  'professionalReport.list.deleteBody':
    '这只会删除这份保存的报告副本。咨询本身、它的摘要和解读都保持原样，你随时可以重新生成报告。',
  'professionalReport.list.deleteConfirm': '删除报告',
  'professionalReport.list.deleted': '已删除报告。',

  'professionalReport.print.back': '返回这次咨询的报告列表',
  'professionalReport.print.button': '打印或存为 PDF',
  'professionalReport.print.note':
    '请点“打印”，再选择“存为 PDF”。打印不是导出：不会记录任何内容，也不会发送到任何地方。',
  'professionalReport.print.notFound': '找不到这份报告，它可能已被删除。',
  'professionalReport.print.loading': '正在载入报告',
  'professionalReport.print.practitioner': '出具人',
  'professionalReport.print.client': '客户',
  'professionalReport.print.when': '日期和时间',
  'professionalReport.print.duration': '时长',
  'professionalReport.print.durationValue': '{minutes} 分钟',
  'professionalReport.print.mode': '方式',
  'professionalReport.print.fee': '费用',
  'professionalReport.print.mode.in_person': '面对面',
  'professionalReport.print.mode.online': '线上',
  'professionalReport.print.mode.email': '邮件',
  'professionalReport.print.mode.recorded': '录制',
  'professionalReport.print.cards': '牌',
  'professionalReport.print.spread': '牌阵：{name}',
  'professionalReport.print.noCards': '这次咨询没有记录任何牌。',
  'professionalReport.print.empty': '空位',
  'professionalReport.print.position': '第 {n} 位',
  'professionalReport.print.upright': '正位',
  'professionalReport.print.reversed': '逆位',
  'professionalReport.print.summary': '摘要',
  'professionalReport.print.interpretations': '解读',
  'professionalReport.print.followups': '跟进计划',
  'professionalReport.print.noFollowups': '没有记录跟进事项。',
  'professionalReport.print.disclaimers': '免责声明',
  'professionalReport.print.version': '模板版本 {version}',

  'professionalReport.retention.title': '待复核的客户',
  'professionalReport.retention.lead':
    '这些客户已到你为他们设定的保留期限。这个列表只告诉你是谁，Seshatlas 绝不会自己删除任何内容：由你逐位决定。',
  'professionalReport.retention.due': '已到期',
  'professionalReport.retention.upcoming': '60 天内到期',
  'professionalReport.retention.dueOn': '请在 {date} 前复核',
  'professionalReport.retention.months': '最后一次接触后 {months} 个月',
  'professionalReport.retention.review': '复核',
  'professionalReport.retention.reviewLabel': '复核{name}',

  'professionalReport.audit.title': '访问与活动',
  'professionalReport.audit.lead':
    '这个人的记录发生过什么：导出、已连接的应用读取、报告、同意和下载。最新的在前。每一行只显示固定的说明，绝不显示占卜的文字。',
  'professionalReport.audit.empty': '这个人还没有任何记录。',
  'professionalReport.audit.more': '显示更多',
  'professionalReport.audit.loading': '正在载入活动记录',
  'professionalReport.audit.openReading': '打开这条占卜',
  'professionalReport.audit.actor.user': '你',
  'professionalReport.audit.actor.system': 'Seshatlas',
  'professionalReport.audit.actor.mcp': '已连接的应用',
  'professionalReport.audit.actor.other': '其他',
  'professionalReport.audit.export.bundle': '导出了一份包含这个人的、给模型用的内容包。',
  'professionalReport.audit.export.chart': '导出了这个人的一张命盘。',
  'professionalReport.audit.mcp.read': '一个已连接的应用读取了包含这个人的占卜。',
  'professionalReport.audit.consent.granted': '记录了同意：这个人同意了。',
  'professionalReport.audit.consent.refused': '记录了同意：这个人不同意。',
  'professionalReport.audit.report.created': '生成了一份报告。',
  'professionalReport.audit.report.deleted': '删除了一份报告。',
  'professionalReport.audit.subject_export.created': '下载了关于这个人的全部内容。',
  'professionalReport.audit.retention.due': '保留期限已到，这个人被列入待复核。',
  'professionalReport.audit.other': '其他活动。',

  'professionalReport.subject.title': '查阅个人资料',
  'professionalReport.subject.lead':
    '如果{name}问你保存了关于他的哪些内容，或要求你删除，都可以在这里办到。',
  'professionalReport.subject.download.title': '下载关于这个人的全部内容',
  'professionalReport.subject.download.body':
    '一个写给{name}看的 zip 文件：他的资料（联系方式为明文）、同意历史和其中引用的同意文本、他参与的每一次咨询和占卜（按你保存的原样）、他的报告、他的照片，以及活动列表。与{name}没有关联的其他人的姓名会换成化名。请妥善保管此文件：里面有个人资料。这次下载会记入活动列表。',
  'professionalReport.subject.download.link': '下载关于{name}的全部内容（.zip）',
  'professionalReport.subject.delete.title': '删除关于这个人的全部内容',
  'professionalReport.subject.delete.lead': '删除分两步。第一步可以撤销，第二步无法撤销。',
  'professionalReport.subject.delete.step1':
    '把{name}移到回收站。此时还没有删除任何内容；这个人被隐藏，可以恢复。',
  'professionalReport.subject.delete.step2':
    '在回收站里选择“永久删除”。你会看到将有哪些改动，选择{name}在占卜里如何显示，并输入一个代码来确认。这会删除他的资料、笔记、关联、同意记录，以及为他生成的每一份报告。系统会留下“曾有内容被删除”的记录，但不含姓名。',
  'professionalReport.subject.delete.trash': '移到回收站',
  'professionalReport.subject.delete.inTrash': '{name}在回收站里。',
  'professionalReport.subject.delete.purge': '永久删除',
  'professionalReport.subject.delete.kept':
    '之前做的备份、镜像文件和下载过的文件仍保持原样。如有必要，请自行删除或替换。',

  'professionalReport.purge.reports':
    '无论你在下面怎么选，为这位客户生成的 {count} 份报告都会被删除。报告里有客户的姓名。',
  'professionalReport.purge.sessions':
    '只有开启下面的某个改写选项时，咨询的摘要和预约编号才会被改写。两个都关闭时，它们保持你写的原样。',
  'professionalReport.purge.done.reports': '已删除 {count} 份报告',
} satisfies Catalog<typeof en>;
