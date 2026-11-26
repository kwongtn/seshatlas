import type { Catalog } from '../catalog-types.js';
import type en from '../en/entities.js';

export default {
  'entities.title': '人物与事物',
  'entities.new': '新建人物或事物',
  'entities.type':
    '{type, select, person {人物} pet {宠物} property {房产} project {项目} event {事件} organization {机构} other {其他}}',
  'entities.typePlural':
    '{type, select, person {人物} pet {宠物} property {房产} project {项目} event {事件} organization {机构} other {其他}}',
  'entities.gender': '{gender, select, female {女} male {男} other {其他}}',
  'entities.gender.none': '不记录',
  'entities.privacy':
    '{p, select, private {私人} client {客户} public_figure {公众人物} other {{p}}}',
  'entities.privacyHint':
    '{p, select, private {你生活中的人或事物。通常选这个。} client {你以专业身份为其占卜的人。请同时打开下面的“这是客户”。} public_figure {名字早已广为人知的人或机构。} other {}}',
  'entities.role':
    '{role, select, querent {问卜者} reader {占卜者} mentioned {被提及} other {{role}}}',

  // 列表
  'entities.list.lead': '占卜所涉及的人、宠物、地方和项目。在问题或笔记里写 @名字 即可关联。',
  'entities.list.search': '搜索人物与事物',
  'entities.list.searchHint': '名字、别名、简介和故事。',
  'entities.list.typeFilter': '只显示',
  'entities.list.clientsOnly': '只看客户',
  'entities.list.view': '查看',
  'entities.list.viewLive': '条目',
  'entities.list.viewTrash': '回收站',
  'entities.list.results': '条目',
  'entities.list.trashResults': '回收站中',
  'entities.list.summary': '{count, plural, =0 {没有条目} other {# 个条目}}',
  'entities.list.noMatch': '没有匹配的条目',
  'entities.list.noMatchBody': '换个名字或别名试试，或清除筛选。',
  'entities.list.clear': '清除筛选',
  'entities.list.trashEmpty': '回收站是空的',
  'entities.list.trashEmptyBody': '移到回收站的条目会留在这里，直到你恢复或永久删除。',
  'entities.list.emptyTitle': '还没有人物或事物',
  'entities.list.emptyBody':
    '添加你为之占卜或与占卜有关的人、宠物、住所或项目。之后在占卜里写 @名字 就能关联：它的页面会汇集提到它的每一次占卜。',
  'entities.list.counts':
    '{stories, plural, other {# 个故事}} · {readings, plural, other {# 次占卜}}',
  'entities.list.deletedAt': '{when} 移到回收站',
  'entities.list.restoreNamed': '恢复 {name}',

  // 同意状态
  'entities.consent.badge':
    '{status, select, missing {未记录同意} refused {拒绝导出给模型} granted {同意导出给模型} not_required {无需同意} other {{status}}}',
  'entities.consent.explain':
    '{status, select, missing {{name}是客户，尚未记录同意。在你记录对方的说法之前，任何包含其内容的东西都不能导出给模型。} refused {{name}不同意导出给模型。任何包含其内容的东西都不能导出给模型。} granted {{name}同意导出给模型。包含其内容的导出至少按下面的方式脱敏。} not_required {{name}不是客户，也没有记录同意。导出按你为每个去向设置的脱敏方式进行。} other {}}',
  'entities.consent.floor': '最低脱敏：{profile}',
  'entities.consent.profileHint':
    '{profile, select, none {名字和故事按原样导出} pseudonymize {名字和别名换成“{pseudonym}”，出生资料只保留到月} strip {其相关段落被删去，提及处换成方括号里的关系词} other {}}',
  'entities.consent.change': '更改',
  'entities.consent.formTitle': '记录对方的说法',
  'entities.consent.formLead':
    '这里记录的是{name}本人对其资料交给模型的表态，以及表态的时间。这不是你替对方做的设置。说法有变时就记录一条新的；以前的记录会保留在历史中。',
  'entities.consent.answer': '对方的回答',
  'entities.consent.yes': '同意导出给模型',
  'entities.consent.yesHint': '其资料可以出现在你交给模型的文字中，至少按下面选择的方式脱敏。',
  'entities.consent.no': '不同意',
  'entities.consent.noHint': '任何包含其内容的东西都不能导出给模型。',
  'entities.consent.redactionMin': '最低脱敏',
  'entities.consent.clientFloor': '客户至少使用化名：其名字绝不会按原样发出。',
  'entities.consent.floorHint':
    '对其相关内容至少采用的脱敏方式。你自己的设置只会更严格，不会更宽松。',
  'entities.consent.when': '表态时间',
  'entities.consent.whenHint': '{tz} 的日期和时间。',
  'entities.consent.whenRequired': '请填写对方表态的日期和时间。',
  'entities.consent.note': '备注',
  'entities.consent.noteHint': '例如“通过邮件同意”。',
  'entities.consent.submit': '记录同意',
  'entities.consent.recorded': '已记录{name}的说法。',
  'entities.consent.history': '历史',
  'entities.consent.historyEmpty': '还没有任何记录。',
  'entities.consent.agreed': '同意',
  'entities.consent.refused': '不同意',
  'entities.consent.current': '当前',

  // 表单
  'entities.alias.add': '添加别名',
  'entities.alias.added': '已添加别名 {alias}',
  'entities.alias.duplicate': '{alias} 已经是别名',
  'entities.alias.max': '最多 {max} 个别名',
  'entities.alias.suggestedLabel': '建议的别名',
  'entities.alias.suggestAdd': '添加别名 {alias}',
  'entities.alias.suggestWhy':
    '脱敏只认得名字和别名。把大家平时对他们的简称加进来，导出时也能一并隐去。',
  'entities.alias.suggestCaps':
    '两到三个大写字母的别名（如“{alias}”）在脱敏时区分大小写：只有完全相同的大写才会被替换。姓名和更长的别名不区分大小写。',
  'entities.alias.removed': '已移除别名 {alias}',
  'entities.form.newTitle': '新建人物或事物',
  'entities.form.newLead': '只需要类型和名字，其余的可以以后再填。',
  'entities.form.editTitle': '编辑{name}',
  'entities.form.editTitleShort': '编辑',
  'entities.form.trashedTitle': '这个条目在回收站中',
  'entities.form.trashedBody': '请先在它的页面上恢复，再编辑。',
  'entities.form.toPage': '前往它的页面',
  'entities.form.who': '是谁或是什么',
  'entities.form.type': '类型',
  'entities.form.name': '名字',
  'entities.form.renameHint': '改名不会改动你已经写下的文字（例如占卜里的 @旧名字）。',
  'entities.form.nameRequired': '请填写名字。',
  'entities.form.nameTooLong': '最多 200 个字符。',
  'entities.form.aliases': '别名',
  'entities.form.aliasesHint':
    '名、小名和昵称都放在这里。脱敏只认得名字和别名：只有当“Clara”是“Clara Client”的别名时，它才会被替换。',
  'entities.form.relationship': '关系',
  'entities.form.relationshipHint':
    '与你的关系：“姐姐”“房东”“我的公寓”。去掉名字时它会成为关系词，例如“[一位同事]”。',
  'entities.form.relationshipTooLong': '最多 100 个字符。',
  'entities.form.summary': '简介',
  'entities.form.summaryHint':
    '支持 Markdown。写长期不变的描述；有日期的笔记请写在页面上的故事里。',
  'entities.form.gender': '性别',
  'entities.form.genderHint': '只有以后的排盘服务（紫微斗数、八字）会用到，其他地方都不读取。',
  'entities.form.property': '房产资料',
  'entities.form.propertyLead': '两个由你自己读取的数字，都可以不填，也不预先替你填写。',
  'entities.form.facing': '朝向（度，用罗盘量得）',
  'entities.form.facingHint': '从正北起顺时针计：0 至小于 360。Seshatlas 不修正磁偏角。',
  'entities.form.facingInvalid': '请填 0 至小于 360 的数字。',
  'entities.form.period': '元运',
  'entities.form.periodHint': '1 至 9 的运。',
  'entities.form.periodNone': '未设定',
  'entities.form.periodInvalid': '请填 1 至 9 的整数。',
  'entities.form.propertyNotAllowed': '房产资料只能保存在“房产”类型的条目上。',
  'entities.form.spellings': '用于计算字母的拼写',
  'entities.form.spellingLatin': '拉丁字母拼写',
  'entities.form.spellingLatinHint':
    '由你自己输入。仅用于数字命理和希伯来字母数值视图，用来计算字母，不取代姓名。',
  'entities.form.spellingLatinInvalid': '请输入 1 到 200 个字符，不含控制字符。',
  'entities.form.spellingHebrew': '希伯来字母拼写',
  'entities.form.spellingHebrewHint':
    '由你自己用希伯来字母输入。仅用于数字命理和希伯来字母数值视图，不取代姓名。保存时去掉元音符号和重音符号。',
  'entities.form.spellingHebrewInvalid': '只能使用希伯来字母和空格。',
  'entities.form.birth': '出生或开始',
  'entities.form.birthLead': '人或宠物的出生、房子的落成或交钥匙、项目的启动。不知道就留空。',
  'entities.form.privacy': '隐私与同意',
  'entities.form.privacyClass': '隐私类别',
  'entities.form.privacyClassHint': '给你自己看的标签。能否离开系统，由“客户”开关和同意决定。',
  'entities.form.isClient': '这是客户',
  'entities.form.isClientHint':
    '在你于其页面上记录同意之前，客户绝不会出现在任何导出给模型的内容中（复制、下载或发送给已连接的应用）。有了同意，其名字也至少会换成化名。',
  'entities.form.pseudonym': '化名',
  'entities.form.pseudonymHint': '这个条目在脱敏导出中的显示名称。留空则自动分配（“Person A”）。',
  'entities.form.pseudonymHintEdit':
    '这个条目在脱敏导出中的显示名称。请保持不变，以便与以前的导出对应。',
  'entities.form.pseudonymRequired': '请填写化名。',
  'entities.form.pseudonymShort': '至少 2 个字符。',
  'entities.form.pseudonymTooLong': '最多 60 个字符。',
  'entities.form.pseudonymTaken': '已有其他条目使用这个化名。',
  'entities.form.pseudonymIsName': '化名不能是任何条目的名字或别名。',
  'entities.form.create': '保存',
  'entities.form.saveChanges': '保存修改',
  'entities.form.created': '已添加{name}。',
  'entities.form.saved': '已保存{name}。',

  // 出生资料
  'entities.birth.calendar': '历法',
  'entities.birth.calendarNone': '不记录出生资料',
  'entities.birth.solarName': '公历',
  'entities.birth.lunarName': '农历',
  'entities.birth.timeKnown': '时间的准确程度',
  'entities.birth.timeKnownHint': '需要时间的命盘，只在时间准确或大致准确时才会计算。',
  'entities.birth.tk':
    '{k, select, exact {准确时间} approximate {大致时间} date_only {只有日期} unknown {时间不详} other {{k}}}',
  'entities.birth.tkHint':
    '{k, select, exact {精确到分钟，例如出生证明上的时间。} approximate {大致知道，例如“天亮前后”。} date_only {只给了日期，不保存时间。} unknown {没有人知道时间，只保存日期。} other {}}',
  'entities.birth.date': '日期',
  'entities.birth.time': '时间',
  'entities.birth.dateRequired': '请填写日期。',
  'entities.birth.timeRequired': '请填写时间，或选择“只有日期”。',
  'entities.birth.lunarDate': '农历日期',
  'entities.birth.lunarYear': '年',
  'entities.birth.lunarYearHint': '1901 至 2099',
  'entities.birth.lunarMonth': '月',
  'entities.birth.lunarDay': '日',
  'entities.birth.leap': '闰月',
  'entities.birth.leapHint': '有些年份会重复的那个月，例如 2025 年的闰六月。',
  'entities.birth.leapShort': '闰月',
  'entities.birth.lunarTimeHint': '当天的本地钟表时间。',
  'entities.birth.yearRange': '请使用 1901 至 2099 之间的年份。',
  'entities.birth.checking': '正在查历法…',
  'entities.birth.lunarPreview': '农历 {date}（{ganzhi}年）',
  'entities.birth.solarPreview': '= {date}（公历）',
  'entities.birth.lunarMissing':
    '历法中没有{date}：那一年没有这个闰月，或者那个月只有 29 天。请另选一天。',
  'entities.birth.lunarOnSave': '保存时会算出农历日期。',
  'entities.birth.previewFailed': '暂时无法核对这个日期，保存时会再核对一次。',
  'entities.birth.lunarInvalidServer':
    '这个农历日期不存在：那一年没有这个闰月，或者那个月只有 29 天。',
  'entities.birth.tz': '时区',
  'entities.birth.tzHint': '读取钟表时间的地方。默认是你的时区。',
  'entities.birth.tzInvalid': '请从列表中选择时区。',
  'entities.birth.place': '地点',
  'entities.birth.placeName': '地名',
  'entities.birth.lat': '纬度',
  'entities.birth.lon': '经度',
  'entities.birth.noLookup': '这里不会联网查询。请从你信任的地图上抄下坐标，或者留空。',
  'entities.birth.latRange': '纬度应在 −90 至 90 之间。',
  'entities.birth.lonRange': '经度应在 −180 至 180 之间。',
  'entities.birth.pair': '纬度和经度要么都填，要么都不填。',
  'entities.birth.locationEmpty': '请给地点填写名称或坐标，或者留空。',
  'entities.birth.placeTooLong': '最多 200 个字符。',
  'entities.birth.source': '来源',
  'entities.birth.sourceHint': '资料从哪里来，例如“本人亲口告诉我”。',
  'entities.birth.sourceTooLong': '最多 500 个字符。',
  'entities.birth.storedTitle': '当前保存的资料',
  'entities.birth.asEntered': '按此输入',

  // 故事
  'entities.story.title': '故事',
  'entities.story.add': '添加故事',
  'entities.story.addSubmit': '添加故事',
  'entities.story.save': '保存故事',
  'entities.story.date': '日期',
  'entities.story.text': '故事',
  'entities.story.textHint': '支持 Markdown。发生了什么，对方告诉了你什么。',
  'entities.story.tags': '标签',
  'entities.story.dateRequired': '请填写日期。',
  'entities.story.textRequired': '请先写下故事。',
  'entities.story.added': '已添加故事。',
  'entities.story.deleted': '已删除故事。',
  'entities.story.restored': '已恢复故事。',
  'entities.story.editNamed': '编辑 {date} 的故事',
  'entities.story.deleteNamed': '删除 {date} 的故事',
  'entities.story.emptyTitle': '还没有故事',
  'entities.story.emptyBody':
    '有日期的笔记：发生了什么，对方告诉了你什么。模型可能需要这些背景，搜索也能找到它们。',

  // 条目页面
  'entities.page.aliases': '又名：{aliases}',
  'entities.page.client': '客户',
  'entities.page.pseudonym': '在脱敏导出中显示为“{pseudonym}”。',
  'entities.page.moveToTrash': '移到回收站',
  'entities.page.inTrash': '这个条目在回收站中。它在其他地方都不显示，恢复之前也不能修改。',
  'entities.page.purge': '永久删除',
  'entities.page.trashed': '已将{name}移到回收站。',
  'entities.page.restored': '已恢复{name}。',
  'entities.page.notFound': '找不到这个条目，它可能已被永久删除。',
  'entities.page.about': '简介',
  'entities.page.noSummary': '还没有简介。',
  'entities.page.birth': '出生或开始',
  'entities.page.noBirth': '没有出生资料。',
  'entities.readings.title': '{count, plural, =0 {占卜} other {占卜 · #}}',
  'entities.readings.emptyTitle': '还没有占卜提到这个条目',
  'entities.readings.emptyBody': '在占卜的问题或笔记里写 @{name}，或者把它选为问卜者。',
  'entities.readings.roles': '在这次占卜中的角色：',
  'entities.charts.title': '推算命盘',
  'entities.charts.recompute': '重新计算',
  'entities.charts.recomputed': '已重新计算。',
  'entities.charts.provider': '{id, select, lunar {农历} moon {月相} other {{id}}}',
  'entities.charts.footer': '由 {provider} v{version} 计算。这是计算结果，不是解读。',
  'entities.charts.emptyTimed': '还没有命盘。出生时间准确或大致准确时，会根据出生资料计算。',
  'entities.charts.emptyNoBirth': '命盘根据出生资料计算。请在“编辑”中添加。',

  // 相关条目
  'entities.related.title': '相关',
  'entities.related.edit': '编辑关联',
  'entities.related.empty': '还没有关联。',
  'entities.related.incoming': '以“{relation}”关联到这里',
  'entities.related.unavailable': '回收站中的条目',
  'entities.related.editorLabel': '{name}的关联',
  'entities.related.editorLead':
    '从{name}指向其他条目的关联。指向{name}的关联请在对方的页面上编辑。',
  'entities.related.none': '还没有关联。',
  'entities.related.relationFor': '与{name}的关系',
  'entities.related.noteFor': '与{name}关联的备注',
  'entities.related.remove': '移除与{name}的关联',
  'entities.related.addTitle': '添加关联',
  'entities.related.target': '条目',
  'entities.related.targetHint': '输入名字或别名，然后选择。',
  'entities.related.relation': '关系',
  'entities.related.relationHint': '例如“伴侣”“归属于”“属于”。',
  'entities.related.note': '备注',
  'entities.related.add': '添加关联',
  'entities.related.added': '已添加与{name}的关联。保存关联后才会生效。',
  'entities.related.save': '保存关联',
  'entities.related.saved': '已保存关联。',
  'entities.related.chooseFirst': '请从列表中选择一个条目。',
  'entities.related.relationRequired': '请说明两者的关系。',
  'entities.related.self': '条目不能关联到自己。',
  'entities.related.unknown': '这个条目已不存在或在回收站中。请移除这条关联。',

  // 离开系统的内容（SPEC §10.5）
  'entities.left.title': '关于这个条目，有哪些内容离开了系统',
  'entities.left.emptyTitle': '关于{name}的内容都没有离开系统',
  'entities.left.emptyBody':
    '包含这个条目的、给模型的复制和下载，以及这个条目本身的下载，都会列在这里。',
  'entities.left.exports': '给模型的导出',
  'entities.left.downloads': '这个条目的下载',
  'entities.left.chartCopy': '出生排盘（Markdown）：{chart}，推算至 {date}，{language}',
  'entities.left.redaction': '脱敏：{profile}',
  'entities.left.openReading': '打开这次占卜',
  'entities.left.download':
    '{readings, plural, other {# 次占卜}}，{attachments, plural, other {# 张照片}}，{size}',
  'entities.left.downloadTransfer':
    '给另一个实例：{readings, plural, other {# 次占卜}}，{attachments, plural, other {# 张照片}}，{size}',
  'entities.left.exportLink': '下载用于查阅个人资料的完整文件：{name}（.zip）',
  'entities.left.exportHint':
    '压缩包里有这个条目（YAML 和 Markdown，含故事和同意历史）、提到它的每一次占卜（包括回收站里的）以及这些占卜的照片，均按保存时的原样，不做脱敏。每次下载都会列在上面。',

  // 导出时
  'entities.exports.title': '导出时',
  'entities.exports.lead':
    '把文字复制或保存给模型时，{name}如何呈现。取这里的选择、设置中该去向的默认值和导出对话框里你的选择三者中最严格的那个。',
  'entities.exports.formHint': '默认取自设置里“新条目在导出中的呈现”。',
  'entities.exports.none': '显示真实姓名',
  'entities.exports.noneHint': '姓名和别名按你写下的原样发出。',
  'entities.exports.pseudonymize': '使用化名',
  'entities.exports.pseudonymizeHint': '姓名和别名会变成“{pseudonym}”；邮箱和电话会被移除。',
  'entities.exports.strip': '移除',
  'entities.exports.stripHint': '姓名和别名会变成角色词，例如“[同事]”；出生资料和地点不会带出。',
  'entities.exports.save': '保存',
  'entities.exports.saved': '已保存{name}在导出中的呈现方式。',
  'entities.exports.savedPartly':
    '已保存，但未能记录它在导出中的呈现方式：{message}请在条目页面设置。',
  'entities.exports.now': '导出时：{profile}，{hint}。',

  // 永久删除
  'entities.purge.title': '永久删除',
  'entities.purge.body':
    '这会删除这个条目及其故事、关联、同意历史和命盘。此操作无法撤销，只会留下“曾有内容被删除”的记录。',
  'entities.purge.previewTitle': '你的日记会有哪些改动',
  'entities.purge.counting': '正在统计……',
  'entities.purge.willChange':
    '这会改动 {readings, plural, other {# 次占卜}}和 {revisions, plural, other {# 个早期修订}}。',
  'entities.purge.asQuerent': '{count, plural, other {# 次占卜}}以他们为问卜者。',
  'entities.purge.asReader': '{count, plural, other {# 次占卜}}以他们为占卜者。',
  'entities.purge.mentionedIn': '{count, plural, other {# 次占卜}}提到了他们；关联会被移除。',
  'entities.purge.interpretations': '{count, plural, other {# 条解读}}（写下的或粘贴的）会被修改。',
  'entities.purge.notesAfter': '{count, plural, other {# 条预测或跟进记录}}会被修改。',
  'entities.purge.otherEntries':
    '{count, plural, other {# 个其他条目}}会被修改（其中含{stories, plural, other {# 个故事}}）。',
  'entities.purge.captions': '{count, plural, other {# 条照片说明}}会被修改。',
  'entities.purge.cases':
    '{count, plural, other {# 个“反推出生时间”案例}}会保留，但不再关联此人；其中保存的旧出生记录会被删除。',
  'entities.purge.casesScrub': '它们的标题、备注和事件备注也会被改写。',
  'entities.purge.skipped': '{count, plural, other {# 个名字或别名}}也被其他条目使用，不会被改写。',
  'entities.purge.replaceLegend': '当{name}是问卜者或占卜者时，显示为',
  'entities.purge.placeholder': '占位代码：{code}',
  'entities.purge.placeholderHint':
    '让{name}在你的各次占卜中仍是同一个匿名参与者，规律因此得以保留。这是化名处理，不是匿名：如果有人拿到含有其 ID 的旧备份或导出，再加上你服务器的密钥，就可能把占位代码对回到这个人。',
  'entities.purge.anonymous': '“anonymous”这个词',
  'entities.purge.anonymousHint': '无法在不同占卜之间关联，因此不再有连续性。这是更强的隐私选择。',
  'entities.purge.replaceRequired': '请选择一项才能继续。',
  'entities.purge.noReplace': '{name}不是任何占卜的问卜者或占卜者，无需替换。',
  'entities.purge.scrubLegend': '同时清理你自己写的文字（可选）',
  'entities.purge.scrubMentions': '替换我文字中的“@{name}”和“@别名”',
  'entities.purge.scrubMentionsHint':
    '会修改你的问题、备注和牌的备注及其早期修订、你写下或粘贴的解读（包括模型的回复）、跟进记录、其他条目的简介和故事，以及照片说明。',
  'entities.purge.scrubPlain': '同时替换不带“@”的{name}的姓名和别名',
  'entities.purge.scrubPlainHint':
    '拉丁字母按整词匹配、不分大小写；中日韩文字则替换每一处出现。像“Will”或“Hope”这样的名字也会改到普通词语，请先看上面的数量。别人更长的名字若包含它（如“Alex Wong”中的“Alex”）则不会被改动。',
  'entities.purge.scrubWarning':
    '这会改写历史（包括早期修订），且无法撤销。你之前做的备份和镜像文件里仍有旧文字。标签和已保存的搜索不会被修改。',
  'entities.purge.codeLead': '请输入它的短 ID 以确认：',
  'entities.purge.input': '短 ID',
  'entities.purge.confirm': '永久删除',
  'entities.purge.mismatch': '与短 ID 不一致。',
  'entities.purge.notDeleted': '它已不在回收站中（已在别处恢复）。请先移到回收站。',
  'entities.purge.done': '已永久删除{name}。',
  'entities.purge.doneReplaced': '凡是他们作为问卜者或占卜者的地方，你的占卜现在显示为{label}。',
  'entities.purge.doneKept':
    '你之前做的备份、镜像文件和导出仍保持原样。如有必要，请自行删除或替换。',
  'entities.purge.count.stories': '{count, plural, other {# 个故事}}',
  'entities.purge.count.links': '{count, plural, other {# 条关联}}',
  'entities.purge.count.consent_records': '{count, plural, other {# 条同意记录}}',
  'entities.purge.count.snapshots': '{count, plural, other {# 个命盘}}',
  'entities.purge.count.readings_unlinked': '{count, plural, other {# 次占卜不再关联}}',
  'entities.purge.count.rewrittenReadings': '{count, plural, other {# 次占卜已改写}}',
  'entities.purge.count.rewrittenRevisions': '{count, plural, other {# 个早期修订已改写}}',

  // 把一个条目转到另一个实例或账户（ET，ADR-0117）：条目页上的导出对话框
  'entities.transfer.export.button': '导出给另一个实例',
  'entities.transfer.export.buttonHint':
    '一个较小的文件，用来导入另一个 Seshatlas，或这里的另一个账户：包含这个条目、提到它的占卜和这些占卜的照片。与它相关的其他条目怎么处理，由你选择。',
  'entities.transfer.export.title': '导出给另一个实例',
  'entities.transfer.export.lead':
    '生成一个文件，另一个 Seshatlas 或这里的另一个账户可以导入。文件里有{name}，以及你在下面选的内容。文件没有加密：请像对待日记本身一样保管它。',
  'entities.transfer.export.loading': '正在查找与这个条目相关的条目……',
  'entities.transfer.export.readings': '包含占卜和照片',
  'entities.transfer.export.readingsOn':
    '{readings, plural, other {# 次占卜}}提到这个条目，另有{attachments, plural, other {# 张照片}}。占卜的解读、预测和后续记录会一起带上；早期修订、导出记录和回收站里的内容不会。',
  'entities.transfer.export.readingsOff': '文件里只有这个条目，以及它关联的条目。',
  'entities.transfer.export.sessions':
    '{count, plural, other {有 # 次提到这个条目的客户咨询不会放进转移文件。}}',
  'entities.transfer.export.relatedTitle': '相关条目',
  'entities.transfer.export.relatedLead':
    '为每个相关条目选择文件里放什么。占位条目只是一个替身，只有你给它的名字。',
  'entities.transfer.export.none': '没有其他条目与这个条目相关，所以不需要再做选择。',
  'entities.transfer.export.why':
    '{why, select, link {由这个条目关联} querent {作为问卜者} reader {作为占卜者} mentioned {在占卜中被提到} other {相关}}',
  'entities.transfer.export.trashed': '在回收站',
  'entities.transfer.export.choiceLegend': '文件里怎样放{name}',
  'entities.transfer.export.placeholder': '用占位条目替代',
  'entities.transfer.export.placeholderHint':
    '文件里只有一个替身：下面这个名字和条目的类型。凡是应用知道的名字和别名，都会换成这个名字。',
  'entities.transfer.export.bring': '一并带上',
  'entities.transfer.export.bringHint':
    '文件里有整个条目：名字、别名、简介、出生资料、故事、关联和同意历史。',
  'entities.transfer.export.bringClientHint':
    '这个条目是客户，所以文件里还会有客户档案：备注和转介来源按原文，联系方式则用这台服务器的密钥加密。',
  'entities.transfer.export.nameLabel': '{name}的占位名称',
  'entities.transfer.export.nameHint':
    '默认是应用已经为这个条目使用的化名，所以除非你亲手输入，真实的名字不会出去。',
  'entities.transfer.export.nameRequired': '请给占位条目起个名字。',
  'entities.transfer.export.nameTaken':
    '文件里已有另一个条目用了这个名字。请给每个占位条目起不同的名字。',
  'entities.transfer.export.noteTitle': '占位条目不等于匿名',
  'entities.transfer.export.note':
    '它只替换应用知道的名字和别名。另一种写法、没有存为别名的昵称、写在照片里的名字，或能指向这个人的细节，仍可能留在文件里。',
  'entities.transfer.export.clientWarn':
    '这个文件会包含客户的档案。请像对待客户本人的档案一样：只发到你本来会发送那份档案的地方，导入完成后就删除它。',
  'entities.transfer.export.submit': '生成文件',
  'entities.transfer.export.making': '正在生成文件……',
  'entities.transfer.export.doneTitle': '文件已生成',
  'entities.transfer.export.doneBody':
    '浏览器已保存 {file}。请到另一边的“人物与事物”里导入它。请妥善保管，导入后就删除。',
  'entities.transfer.export.doneSkipped':
    '占位条目没能清除全部：文件里有 {count, plural, other {# 处}}可能仍显示着名字。别的条目共用的词会被保留，最后的检查也可能还会发现名字。发送文件之前，请先通读一遍。',

  // 导入对话框，从“人物与事物”打开
  'entities.transfer.import.open': '导入',
  'entities.transfer.import.title': '导入条目',
  'entities.transfer.import.lead':
    '请选择用“导出给另一个实例”生成的文件。在你看过会发生什么并按下“导入”之前，不会写入任何内容。',
  'entities.transfer.import.file': '转移文件（.zip）',
  'entities.transfer.import.fileHint':
    '条目页上的“下载关于它的全部内容”是用于查阅个人资料的，不能导入。',
  'entities.transfer.import.checking': '正在检查文件……',
  'entities.transfer.import.checkAgain': '重新检查',
  'entities.transfer.import.reportLead':
    '文件里有 {count, plural, other {# 个条目}}。下面是导入会做的事。目前还没有写入任何内容。',
  'entities.transfer.import.blocking': '有些问题必须先解决才能导入。它们标着“必须处理”。',
  'entities.transfer.import.stale': '你改了选择。请先重新检查，看看会发生什么，再导入。',
  'entities.transfer.import.needTarget': '请先选好要合并到哪个条目，再重新检查。',
  'entities.transfer.import.changed':
    '准备导入期间有内容发生了变化，或者还有问题没解决。没有导入任何内容。请重新检查，然后再导入。',
  'entities.transfer.import.again': '仍然再次导入这个文件',
  'entities.transfer.import.importing': '正在导入……',
  'entities.transfer.import.entries': '文件里的条目',
  'entities.transfer.import.role':
    '{role, select, root {被导出的条目} bring {一并带上的条目} placeholder {占位条目} other {{role}}}',
  'entities.transfer.import.action': '怎样处理{name}',
  'entities.transfer.import.action.create': '新建',
  'entities.transfer.import.action.create_new_id': '用新 ID 新建',
  'entities.transfer.import.action.merge': '合并到……',
  'entities.transfer.import.action.skip': '跳过',
  'entities.transfer.import.actionHelp':
    '{action, select, create {用这个条目新建一个条目。} create_new_id {新建一个条目，使用它自己的新 ID。} merge {把两者合在一起。你已有的内容不会被删除。} skip {这个条目的任何内容都不导入。需要它作为问卜者或占卜者的占卜也不会导入。} other {}}',
  'entities.transfer.import.mergePick': '把{name}合并到',
  'entities.transfer.import.mergePickHint': '按名字或别名搜索你的条目。回收站里的条目不会列出。',
  'entities.transfer.import.mergeInto': '将合并到{name}。',
  'entities.transfer.import.mergeTarget': '请选择要合并到的条目。',
  'entities.transfer.import.prefer': '两边不一致时',
  'entities.transfer.import.preferMine': '保留我的',
  'entities.transfer.import.preferTheirs': '采用文件里的',
  'entities.transfer.import.preferHelp':
    '无论怎么选，只有一边有的内容都会补上：别名、故事和关联。这里决定的是两边不一致的单个值，比如简介。',
  'entities.transfer.import.preferTheirsWarn':
    '采用文件里的，会把你的内容（标着“我的”的那些）替换成文件里的。这无法撤销，只能靠手工改回去。',
  'entities.transfer.import.candidates': '你已有的同名或同别名条目',
  'entities.transfer.import.mergeThis': '合并到这个条目',
  'entities.transfer.import.mergeThisNamed': '合并到{name}',
  'entities.transfer.import.rename': '这个条目的新名字',
  'entities.transfer.import.renameHint': '请选一个不是你其他条目化名的名字。',
  'entities.transfer.import.diffs': '不一致的地方',
  'entities.transfer.import.diffField':
    '{field, select, name {名字} relationship {关系} summary {简介} gender {性别} spellings {用于计算字母的拼写} birth {出生} property {房产资料} privacy_class {隐私} other {{field}}}',
  'entities.transfer.import.mine': '我的',
  'entities.transfer.import.theirs': '文件里的',
  'entities.transfer.import.empty': '（空）',
  'entities.transfer.import.adds':
    '将补充 {stories, plural, other {# 个故事}}、{aliases, plural, other {# 个别名}}和 {links, plural, other {# 条关联}}。',
  'entities.transfer.import.totals': '占卜和照片',
  'entities.transfer.import.totalsNone': '文件里没有占卜。',
  'entities.transfer.import.totalsToImport': '{count, plural, other {将导入 # 次占卜。}}',
  'entities.transfer.import.totalsHere':
    '{count, plural, other {# 次占卜已经在这里，不会重复导入。}}',
  'entities.transfer.import.totalsLeftOut':
    '{count, plural, other {# 次占卜不会导入，因为它们的问卜者或占卜者被跳过了。}}',
  'entities.transfer.import.totalsPhotos': '将添加 {count, plural, other {# 张照片}}（{size}）。',
  'entities.transfer.import.totalsStatus': '解读保持原来的状态：应用写的文字在你接受之前仍是待定。',
  'entities.transfer.import.severity':
    '{severity, select, info {说明} warning {提醒} blocking {必须处理} other {{severity}}}',
  'entities.transfer.import.issues': '关于这个文件',
  'entities.transfer.import.issue.unknown': '文件里有需要你留意的地方（代码 {code}）。',
  'entities.transfer.import.issue.ID_EXISTS_HERE':
    '这个条目已经在你的日记里。默认会合并到你已有的那个，两边不一致时保留你的内容。',
  'entities.transfer.import.issue.NAME_MATCH_OTHER':
    '你已有名字或别名相同的条目。如果是同一个人或事物，请合并到它。',
  'entities.transfer.import.issue.NAME_IS_PSEUDONYM':
    '文件里的名字是你另一个条目的化名，两者会被混淆。请给这个条目换一个名字。',
  'entities.transfer.import.issue.NAME_IS_PSEUDONYM.alias':
    '{count, plural, other {# 个别名没有导入，因为它们是你其他条目的化名。}}',
  'entities.transfer.import.issue.TYPE_MISMATCH':
    '你选的条目类型不同。请另选一个，或把这个条目新建。',
  'entities.transfer.import.issue.TARGET_TRASHED': '你选的条目在回收站里。请先恢复它，或另选一个。',
  'entities.transfer.import.issue.TARGET_UNKNOWN': '你选的条目在这里不存在。请另选一个。',
  'entities.transfer.import.issue.DECISION_UNKNOWN':
    '有一项选择指向了文件里没有的条目。请关闭这个窗口，重新选择文件。',
  'entities.transfer.import.issue.PURGED_HERE':
    '这个 ID 的条目之前已从你的日记里永久删除。它会以新 ID 重新新建。',
  'entities.transfer.import.issue.PLACEHOLDER_STUB':
    '这是导出的那一边起了名字的替身，只有名字和类型。真正的条目可能已经在这里。如果是，请选“合并到……”并选中它。',
  'entities.transfer.import.issue.CONSENT_RESET':
    '把内容分享给模型的同意会重置为“未记录”，需要重新征得。同意历史会一并带过来。',
  'entities.transfer.import.issue.CLIENT_NOT_MERGED':
    '文件里这是客户，但你要合并到的条目不是。客户档案不会复制过去。',
  'entities.transfer.import.issue.CLIENT_NOT_IMPORTED':
    '文件里这是客户，但这里没有开启专业模式。它会作为普通的私人条目导入，不带客户档案。',
  'entities.transfer.import.issue.CONTACT_NOT_IMPORTED':
    '客户的联系方式是用这台服务器没有的密钥加密的，所以没有导入。客户档案的其余部分会导入。',
  'entities.transfer.import.issue.ALIASES_TRUNCATED':
    '{count, plural, other {# 个别名没有导入，因为一个条目最多有 50 个别名。}}',
  'entities.transfer.import.issue.LINKS_DROPPED':
    '{count, plural, other {# 条关联没有导入，因为它们指向的条目不会导入。}}',
  'entities.transfer.import.issue.MENTIONS_DROPPED':
    '{count, plural, other {占卜里的 # 处提及没有导入，因为被提到的条目被跳过了。}}',
  'entities.transfer.import.issue.PACK_MISSING':
    '{count, plural, other {# 次占卜用的牌组或牌阵这里还没有安装。它们会按原样导入，安装对应的包之后才能完整显示。}}',
  'entities.transfer.import.issue.QUOTA_EXCEEDED':
    '文件里的照片会让你超出存储上限。请先腾出一些空间。',
  'entities.transfer.import.issue.ALREADY_IMPORTED':
    '这个文件之前导入过（{at}）。再导入一次，可能会把同样的条目再加一遍。',
  'entities.transfer.import.issue.AGENT_TEXT_PENDING':
    '{count, plural, other {# 条由助手写的解读会以“待定”状态导入，你需要重新接受它们。}}',
  'entities.transfer.import.issue.CONSENT_REFUSAL_KEPT':
    '拒绝把这个条目分享给模型的记录会保留。同意不会被带过来：如果需要，请重新记录。',
  'entities.transfer.import.issue.SESSIONS_NOT_IMPORTED':
    '文件里有客户咨询。它们不会导入：咨询从不随转移带走。',
  'entities.transfer.import.issue.PHOTO_SKIPPED': '{count, plural, other {# 张照片不会被添加。}}',
  'entities.transfer.import.invalid.NOT_A_ZIP': '这不是应用能读取的 zip，或者超出了大小限制。',
  'entities.transfer.import.invalid.NO_MANIFEST':
    '这个 zip 不是用“导出给另一个实例”生成的。请用这个选项重新导出条目；用于查阅个人资料的下载不能导入。',
  'entities.transfer.import.invalid.MANIFEST':
    '里面的文件清单与实际的文件对不上。这个 zip 可能已损坏或被改动过。',
  'entities.transfer.import.invalid.FILE': '里面有文件的格式不对。这个 zip 可能已损坏或被改动过。',
  'entities.transfer.import.invalid.MISMATCH':
    '里面的文件彼此不一致。这个 zip 可能已损坏或被改动过。',
  'entities.transfer.import.invalid.REFERENCE':
    '文件里有一次占卜提到的条目不在文件里。请重新导出这个条目。',
  'entities.transfer.import.invalid.ATTACHMENT':
    '文件里有一张照片与它的记录对不上。这个 zip 可能已损坏。',
  'entities.transfer.import.invalid.other': '这个文件不是有效的转移文件，或者太大了。',
  'entities.transfer.import.busy': '这台服务器上有另一个导入正在进行。请一分钟后再试。',
  'entities.transfer.import.doneTitle': '导入完成',
  'entities.transfer.import.doneCreated': '{count, plural, other {新建了 # 个条目}}',
  'entities.transfer.import.doneMerged': '{count, plural, other {# 个条目已合并到你已有的条目}}',
  'entities.transfer.import.doneReadings': '{count, plural, other {导入了 # 次占卜}}',
  'entities.transfer.import.donePhotos': '{count, plural, other {添加了 # 张照片}}',
  'entities.transfer.import.openRoot': '打开导入的条目',
  'entities.transfer.import.rootSkipped': '被导出的条目本身被跳过了，所以没有可打开的条目。',
} satisfies Catalog<typeof en>;
