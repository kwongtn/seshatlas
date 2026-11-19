import type { Catalog } from '../catalog-types.js';
import type en from '../en/mcp.js';

export default {
  'mcp.appName.deleted': '已删除的应用',
  'mcp.appName.unknown': '未知的应用',
  'mcp.scope.label':
    '{scope, select, packs_read {牌组、牌阵与牌义} readings_read {你的占卜} context_read {日历与星象信息} stats_read {统计} entities_read {人物与事物} entities_read_sensitive {人物的私密资料} interpretations_write {提出解读} other {{scope}}}',
  'mcp.scope.hint':
    '{scope, select, packs_read {牌组、牌阵与牌义，包括你自己给牌义加的个人笔记。不包含你的占卜。} readings_read {问题、你抽到的牌、笔记和标签，以及你已采纳的解读。永远不包含还在等待确认的解读。} context_read {应用查询某一天的月相、农历和行星位置。不涉及你本人或你的占卜。} stats_read {根据你的占卜算出的数量和规律。} entities_read {你记录的人物与事物的名字、别名、关系和简介，按下面的隐私处理方式呈现。} entities_read_sensitive {人物的出生资料、性别和人生故事，以及据出生资料算出的紫微斗数、八字和西方本命盘。应用能申请到的最敏感的内容。} interpretations_write {把文字放进你的“待确认”列表。在你采纳之前它不算数，也不会产生预测。} other {}}',
  'mcp.scope.group':
    '{group, select, read {读取你的日记} people {读取人物资料} write {提出文字} other {{group}}}',
  'mcp.scope.private': '私密资料',
  'mcp.scope.writes': '等你确认',
  'mcp.scope.never':
    '任何应用都不能记录占卜、回顾或评分，不能修改你已记录的内容，也不能自己采纳自己写的文字。这些都只属于你。',
  'mcp.scope.none': '请至少选择一项权限。',
  'mcp.scope.count': '{count, plural, other {# 项权限}}',

  'mcp.profile.legend': '这个应用看到的人物是什么样子',
  'mcp.profile.label':
    '{profile, select, none {不处理} pseudonymize {使用化名} strip {移除人物} other {{profile}}}',
  'mcp.profile.short':
    '{profile, select, none {真实姓名} pseudonymize {化名} strip {已移除人物} other {{profile}}}',
  'mcp.profile.desc':
    '{profile, select, none {真实姓名会按你输入的样子出现。} pseudonymize {你记录的人物与事物的名字会变成“某人 A”之类的代号，你自己写的笔记里也一样。应用可以认出同一个人出现在不同占卜里，但不知道他是谁。} strip {人物只以“问卜者”之类的角色词出现，其他资料一概省略。最稳妥的选择，只是读起来没那么个人化。} other {}}',
  'mcp.profile.noneWarning':
    '这个应用将收到你日记中人物的真实姓名和资料，它们会离开这台服务器。只对你自己运行或完全信任的程序选择这一项。无论怎么选，被你标为客户的人仍受他们自己的授权保护。',
  'mcp.profile.floor': '某个人自己的授权只会让这里更严格，不会放宽。',

  'mcp.clients.label': '允许这个应用看到你的客户',
  'mcp.clients.hint':
    '客户是你为之占卜的人。默认情况下应用完全看不到客户，提到客户的占卜对它来说根本不存在。如果你允许，客户在同意共享之前仍然是隐藏的，上面的隐私处理方式也照样适用。',
  'mcp.clients.short': '{allowed, select, true {可以看到客户} other {看不到客户}}',

  'mcp.rate.short': '每分钟最多 {count} 次调用',
  'mcp.rate.label': '每分钟调用次数',
  'mcp.rate.hint': '超过这个次数，应用会被要求等一等。范围 1 到 6,000。',
  'mcp.rate.invalid': '请填写 1 到 6,000 之间的整数。',

  'mcp.consent.title': '连接应用',
  'mcp.consent.eyebrow': '连接请求',
  'mcp.consent.lead':
    '有一个应用请求连接你的日记。在你批准之前不会共享任何内容，之后你也随时可以切断。',
  'mcp.consent.app': '这个应用',
  'mcp.consent.name': '它给自己起的名字',
  'mcp.consent.nameHint': '名字是应用自己取的，Seshatlas 无法核实。比起名字，更要看下面的地址。',
  'mcp.consent.sendsTo': '你的浏览器将返回到',
  'mcp.consent.fullAddress': '完整地址：{uri}',
  'mcp.consent.loopback':
    '这个地址在你自己的电脑上：此处运行的任何程序都可能在监听，不一定是你打开的那个应用。',
  'mcp.consent.checkIt': '这是你刚刚从一个可信的应用发起的吗？如果不是，请选择“拒绝”。',
  'mcp.consent.new.title': '有一个新的应用请求连接。',
  'mcp.consent.new.body':
    '批准的同时，也是第一次批准这个应用。在此之前它什么都读不到。你可以在“已连接的应用”里调整它能看到什么，或者随时切断它。',
  'mcp.consent.returning.title': '这个应用已经连接过了。',
  'mcp.consent.returning.body':
    '它请求重新登录。目前它可以使用{permissions}，人物显示为{profile}，并且{clients}。你在下面的选择会取代这些设置。',
  'mcp.consent.clientsAllowed': '它可以看到客户',
  'mcp.consent.clientsHidden': '它看不到客户',
  'mcp.consent.permissions': '它可以做什么',
  'mcp.consent.permissionsLead':
    '勾选你愿意给的权限。它申请的已经勾上，你可以取消其中任何一项，也可以多给一些。',
  'mcp.consent.privacy': '隐私',
  'mcp.consent.limit': '它每分钟最多可以调用 {count} 次，你之后可以修改。',
  'mcp.consent.approve': '批准',
  'mcp.consent.deny': '拒绝',
  'mcp.consent.decisionHint':
    '“批准”会带着授权把你送回 {host}；“拒绝”也会送你回去，并告诉应用你的答复是不同意。',
  'mcp.consent.expires': '这个请求在 {when} 之前一直有效。',
  'mcp.consent.working': '正在提交你的决定…',
  'mcp.consent.approved.title': '已批准',
  'mcp.consent.approved.body': '正在带你返回 {host}。如果没有反应，请使用下面的链接。',
  'mcp.consent.denied.title': '已拒绝',
  'mcp.consent.denied.body': '已告诉应用你不同意，它什么都读不到。正在带你返回 {host}。',
  'mcp.consent.continue': '前往 {host}',
  'mcp.consent.refused.title': '你的决定已记录，但我没有跟随链接',
  'mcp.consent.refused.body':
    '服务器返回的地址不是这个应用登记的地址（{host}），所以停留在了这个页面。请关闭此标签页，并到“已连接的应用”查看。',
  'mcp.consent.closed.title': '这个请求已经结束',
  'mcp.consent.closed.body':
    '它已过期（请求的有效期为 10 分钟），或者已经处理过。没有共享任何内容。请回到应用重新发起连接。',
  'mcp.consent.missing.title': '这个链接不完整',
  'mcp.consent.missing.body':
    '连接请求的地址里应该带有编号，这个链接里没有。请回到应用重新发起连接。',
  'mcp.consent.apps': '已连接的应用',

  'mcp.apps.title': '已连接的应用',
  'mcp.apps.lead': '可以读取你的日记或提出解读的程序。每个应用能看到什么由你决定，也可以随时切断。',
  'mcp.apps.back': '设置',
  'mcp.apps.status.title': '这台服务器',
  'mcp.apps.status.off':
    'MCP 已关闭，任何应用都无法连接。你创建的应用和令牌仍保留在下面，但在你重新打开之前谁也用不了。',
  'mcp.apps.status.offOperator':
    '这台服务器的运维人员关闭了 MCP（SESHATLAS_MCP_ENABLED=false），任何应用都无法连接。你创建的应用和令牌仍保留在下面。',
  'mcp.apps.status.on': '应用可以通过这个地址连接：',
  'mcp.apps.status.address': '连接器使用的地址',
  'mcp.apps.status.copy': '复制地址',
  'mcp.apps.status.copied': '地址已复制。',
  'mcp.apps.status.copyFailed': '这里无法复制。请选中地址后自行复制。',
  'mcp.apps.status.hosted': '托管的连接器（claude.ai、ChatGPT、Gemini 应用）可以登录这台服务器。',
  'mcp.apps.status.noHttps.title': '托管的连接器目前还无法访问这台服务器',
  'mcp.apps.status.noHttps.body':
    'claude.ai、ChatGPT 和 Gemini 应用是从互联网访问你的服务器的，所以需要一个公开的 https 地址，用 SESHATLAS_PUBLIC_URL 设置。这台服务器还没有。本机上的程序仍然可用：在下面为 Claude Desktop 或 Claude Code 创建一个本地令牌即可。项目里的《连接 LLM 客户端》指南（docs/MCP-CLIENTS.md）介绍了 Tailscale Funnel、Cloudflare Tunnel 和自建服务器的做法。',
  'mcp.apps.status.waiting': '{count, plural, =0 {} other {有 # 个应用在等你批准。}}',
  'mcp.apps.status.rate': '新应用在你修改之前，每分钟最多可调用 {count} 次。',
  'mcp.apps.createToken': '创建本地令牌',
  'mcp.apps.listLabel': '已连接的应用',
  'mcp.apps.empty.title': '还没有连接任何应用',
  'mcp.apps.empty.body':
    '用本地令牌连接 Claude Desktop 或 Claude Code，不需要公开地址。托管的连接器需要先有一个 https 地址。',
  'mcp.apps.loadFailed': '无法加载已连接的应用',
  'mcp.apps.kind': '{kind, select, local {本地令牌} other {应用}}',
  'mcp.apps.status':
    '{status, select, approved {使用中} pending {等待批准} revoked {已撤销} other {{status}}}',
  'mcp.apps.expiredToken': '令牌已过期',
  'mcp.apps.facts.permissions': '可以做',
  'mcp.apps.facts.people': '人物显示为',
  'mcp.apps.facts.clients': '客户',
  'mcp.apps.facts.rate': '频率限制',
  'mcp.apps.facts.lastUsed': '最近使用',
  'mcp.apps.facts.calls': '调用次数',
  'mcp.apps.facts.created': '创建于',
  'mcp.apps.facts.tokenEnds': '令牌有效期至',
  'mcp.apps.facts.sends': '返回到',
  'mcp.apps.facts.revoked': '撤销于',
  'mcp.apps.facts.waitingUntil': '若未批准，将在此时消失',
  'mcp.apps.never': '从未',
  'mcp.apps.rate': '每分钟 {count} 次',
  'mcp.apps.callsKnown': '{count, plural, other {# 次调用}}',
  'mcp.apps.callsMore': '{count} 次以上调用',
  'mcp.apps.callsNone': '还没有',
  'mcp.apps.callsUnknown': '…',
  'mcp.apps.clientsYes': '可以看到',
  'mcp.apps.clientsNo': '看不到',
  'mcp.apps.waitingItems': '{count, plural, other {# 条解读等待确认}}',
  'mcp.apps.pendingHow':
    '它目前什么都读不到。要批准它，请从应用里重新发起连接：你会在这里看到授权页面。如果不处理，24 小时后它会被删除。',
  'mcp.apps.edit': '编辑',
  'mcp.apps.editLabel': '编辑 {name}',
  'mcp.apps.activity': '活动记录',
  'mcp.apps.activityLabel': '{name} 的活动记录',
  'mcp.apps.revoke': '撤销',
  'mcp.apps.revokeLabel': '撤销 {name}',
  'mcp.apps.delete': '删除',
  'mcp.apps.deleteLabel': '删除 {name}',
  'mcp.apps.hostsLabel': '回调地址',
  'mcp.apps.permissionsLink': '查看权限',
  'mcp.apps.permissionsLinkLabel': '查看权限：{name}',
  'mcp.apps.asking': '它在请求更多权限。',
  'mcp.apps.askingLink': '去回应',

  'mcp.edit.title': '编辑 {name}',
  'mcp.edit.lead': '修改从应用的下一次调用开始生效，它已持有的令牌也一样，不需要重新登录。',
  'mcp.edit.widening':
    '你新增的权限从应用的下一次调用开始生效。请逐项看清：这些并不是应用自己申请的。',
  'mcp.edit.save': '保存修改',
  'mcp.edit.saved': '已保存。',
  'mcp.edit.nothing': '没有任何修改。',

  'mcp.revoke.title': '撤销 {name}？',
  'mcp.revoke.body':
    '它的访问会立即停止：它持有的每个令牌从下一次调用起都会被拒绝，包括正在进行的调用。应用会以“已撤销”的状态留在列表里，历史记录也保留。',
  'mcp.revoke.again': '想再次允许它，请从应用重新发起连接，并在授权页面再批准一次。',
  'mcp.revoke.confirm': '撤销',
  'mcp.revoke.done': '已撤销 {name}，它的令牌不再有效。',

  'mcp.delete.title': '删除 {name}？',
  'mcp.delete.body':
    '它和它的令牌会从列表中移除，访问也随之停止。审计日志和“它收到过什么”的记录会保留。它提出但你还没处理的解读仍留在“待确认”里。',
  'mcp.delete.confirm': '删除',
  'mcp.delete.done': '已删除 {name}。',

  'mcp.token.title': '创建本地令牌',
  'mcp.token.lead':
    '供本机上的程序使用，例如 Claude Desktop 或 Claude Code，通过 seshatlas-mcp 桥接程序连接。不需要公开地址。',
  'mcp.token.name': '名称',
  'mcp.token.nameHint': '方便你在列表里认出它，例如“Claude Desktop”。',
  'mcp.token.nameRequired': '请给令牌起个名字（最多 80 个字符）。',
  'mcp.token.days': '有效天数',
  'mcp.token.daysHint': '1 到 365 天。到期后令牌失效，需要重新创建。',
  'mcp.token.daysInvalid': '请填写 1 到 365 之间的整数。',
  'mcp.token.create': '创建令牌',
  'mcp.token.scopesLead': '它可以做什么',
  'mcp.token.scopesHint':
    '新令牌一开始只有{defaults}。只有程序确实需要时才多勾；之后可以在“权限”里修改。',
  'mcp.token.more': '更多权限（未勾选）',
  'mcp.token.revealTitle': '你的令牌',
  'mcp.token.once':
    '请现在复制。它只显示这一次，系统只保存它的哈希值：包括你在内，谁都无法再次看到它。如果弄丢了，请撤销这个令牌再创建一个。',
  'mcp.token.value': '令牌',
  'mcp.token.copy': '复制令牌',
  'mcp.token.copied': '令牌已复制。',
  'mcp.token.copyFailed': '这里无法复制。请选中令牌后自行复制。',
  'mcp.token.secret': '下面的配置里包含令牌，请像对待口令一样保管，不要粘贴到别处。',
  'mcp.token.build': '先在项目文件夹里构建一次桥接程序：',
  'mcp.token.pathNote': '请把 /absolute/path/to/seshatlas 换成这台电脑上项目所在的文件夹。',
  'mcp.token.desktop': 'Claude Desktop',
  'mcp.token.desktopHint':
    '设置 → 开发者 → 编辑配置，然后把下面这段加进 claude_desktop_config.json：',
  'mcp.token.code': 'Claude Code',
  'mcp.token.codeHint': '在终端里运行一次：',
  'mcp.token.copySnippet': '复制',
  'mcp.token.snippetCopied': '已复制。',
  'mcp.token.done': '我已复制好',
  'mcp.token.lostWarning': '令牌没有被复制，也无法再次显示。如果需要，请撤销这个令牌再创建一个。',
  'mcp.token.expires': '有效期至 {when}。',

  'mcp.pending.title': '待确认',
  'mcp.pending.lead':
    '已连接的应用在等你处理的事：它们提出的文字，以及它们申请的权限。在你决定之前，没有什么会算数，也没有什么权限会被给出。',
  'mcp.pending.proposalsLead':
    '已连接的应用提出的解读。它们还不是你的记录：在你采纳之前，任何占卜、搜索、导出、统计或待回顾事项都不会显示它们。',
  'mcp.pending.empty.title': '没有等你处理的内容。',
  'mcp.pending.empty.body':
    '已连接的应用提出解读后，会出现在这里等你确认。可以先在“已连接的应用”里连接一个。',
  'mcp.pending.empty.filtered': '这里没有等待处理的内容。',
  'mcp.pending.openApps': '已连接的应用',
  'mcp.pending.showAll': '显示所有等待处理的内容',
  'mcp.pending.filter.client': '仅显示来自 {name} 的',
  'mcp.pending.filter.reading': '仅显示某一次占卜的',
  'mcp.pending.loadFailed': '无法加载待确认列表',
  'mcp.pending.more': '加载更多',
  'mcp.pending.count': '{count, plural, other {有 # 条解读在等你。}}',
  'mcp.pending.waiting': '等你确认',
  'mcp.pending.received': '收到于 {when}',
  'mcp.pending.from': '来自 {app}',
  'mcp.pending.appGone': '已删除的应用',
  'mcp.pending.for': '对应的占卜',
  'mcp.pending.openReading': '打开这次占卜',
  'mcp.pending.readingTitle': '{when}的占卜',
  'mcp.pending.writtenBy': '{author}，由应用 {app} 送来。还不是你的记录。语言：{language}。',
  'mcp.pending.noQuestion': '没有写问题',
  'mcp.pending.warnings': '采纳之前请留意',
  'mcp.pending.stale':
    '这次占卜在它写完之后又被修改过。它针对的是第 {answered} 版，占卜现在是第 {current} 版，内容可能已经对不上了。',
  'mcp.pending.trailerError':
    '末尾的结构化部分无法读取，所以采纳后不会产生预测。正文本身没有问题。',
  'mcp.pending.noTrailer':
    '末尾没有结构化部分，所以采纳后不会产生预测或回顾提醒。之后你可以手动添加。',
  'mcp.pending.body': '它写的内容',
  'mcp.pending.predictions':
    '{count, plural, =0 {采纳后不会产生预测。} other {采纳后会产生这 # 条预测和对应的回顾提醒：}}',
  'mcp.pending.confidence': '把握度 {value}%',
  'mcp.pending.accept': '原样采纳',
  'mcp.pending.edit': '编辑后采纳',
  'mcp.pending.reject': '拒绝',
  'mcp.pending.acceptHint':
    '采纳是你自己的决定，而且会先请你确认：文字会进入这次占卜，并标明由模型撰写。',
  'mcp.pending.accepted':
    '已采纳。它现在是这次占卜的一部分，标明由 {author} 撰写，经由应用 {app} 送来。{count, plural, =0 {} other {已创建 # 条预测和对应的回顾提醒。}}',
  'mcp.pending.openAfter': '打开这次占卜',
  'mcp.pending.rejected': '已拒绝，它不会再显示在任何地方。',
  'mcp.pending.gone': '这一条已经不在等待状态了：它在别处被处理过。列表已刷新。',
  'mcp.pending.editTitle': '编辑后再采纳',
  'mcp.pending.editLabel': '解读的文字',
  'mcp.pending.editHint':
    '这就是将要保存的文字。它仍会标明由 {author} 撰写，所以只适合删减或更正；想用自己的话署上你的名字，请在占卜页使用“自己写解读”。',
  'mcp.pending.editTrailer':
    '上面列出的预测保持不变，除非你的文字末尾带有自己的结构化 JSON 代码块：那样它会取代这些预测。',
  'mcp.pending.editTab': '编辑',
  'mcp.pending.previewTab': '预览',
  'mcp.pending.editTabs': '编辑或预览',
  'mcp.pending.editEmpty': '文字不能为空。',
  'mcp.pending.editTooLong': '文字超过了 200,000 个字符。',
  'mcp.pending.acceptEdited': '采纳修改后的文字',
  'mcp.pending.cancel': '取消',
  'mcp.pending.rejectTitle': '拒绝这条解读？',
  'mcp.pending.rejectBody':
    '它会离开列表，不会再显示在占卜页、搜索、导出里，也不会提供给任何应用。它不会被删除：被拒绝的解读只为审计日志保留，不在其他任何地方显示。',
  'mcp.pending.rejectConfirm': '拒绝',

  'mcp.audit.title': '审计日志',
  'mcp.audit.lead':
    '应用在你的服务器上做了什么，以及你对它们做了什么决定。这里只记录“发生过什么”，不记录内容：不保存占卜、姓名或解读的文字。',
  'mcp.audit.who': '谁',
  'mcp.audit.what': '什么',
  'mcp.audit.anyone': '任何人',
  'mcp.audit.anything': '任何操作',
  'mcp.audit.actor.user': '你',
  'mcp.audit.actor.system': '服务器',
  'mcp.audit.actor.mcp': '任何应用（调用工具）',
  'mcp.audit.actor.oauth': '任何应用（登录）',
  'mcp.audit.actor.app': '{name}（调用工具）',
  'mcp.audit.actorName.user': '你',
  'mcp.audit.actorName.system': '服务器',
  'mcp.audit.actorName.other': '{actor}',
  'mcp.audit.action':
    '{action, select, mcp.tool_call {调用工具} oauth.client_registered {应用登记} oauth.client_approved {首次批准应用} oauth.authorized {应用获得授权} oauth.denied {请求被拒绝} oauth.token_issued {签发访问令牌} oauth.token_revoked {令牌被撤销} oauth.code_reuse {授权码被重复使用} oauth.refresh_reuse {刷新令牌被重复使用} mcp.client_updated {应用设置被修改} mcp.client_revoked {应用被撤销} mcp.client_deleted {应用被删除} mcp.local_token_created {创建本地令牌} interpretation.accepted {采纳解读} interpretation.rejected {拒绝解读} account.created {账户已创建} account.reset {口令已重置} account.reset_issued {已发出重置链接} account.role_changed {角色已更改} account.quota_changed {存储上限已更改} account.disabled {账户已停用} account.enabled {账户已启用} account.purged {账户已移除} account.export {数据已下载} invite.created {已创建邀请} invite.revoked {邀请已撤回} invite.accepted {邀请已接受} consent_text.create {已保存同意书文本} report.create {已生成报告} report.delete {报告已删除} retention.due {保留期检查} retention.failed {保留期检查失败} other {{action}}}',
  'mcp.audit.sentence':
    '{action, select, mcp.tool_call {{actor}使用了工具 {tool}。} oauth.client_registered {有一个应用登记了自己，正在等你批准。} oauth.client_approved {你首次批准了 {target}。} oauth.authorized {你批准了 {target} 的一次新登录。} oauth.denied {你拒绝了 {target} 的请求。} oauth.token_issued {{target} 获得了一个访问令牌。} oauth.token_revoked {{target} 的一个令牌被撤销。} oauth.code_reuse {{target} 的一个授权码被使用了两次，由它产生的一切都已撤销。} oauth.refresh_reuse {{target} 的一个刷新令牌被使用了两次，该次登录已撤销。} mcp.client_updated {你修改了 {target} 的设置{fields}。} mcp.client_revoked {你撤销了 {target}。} mcp.client_deleted {你删除了一个应用。} mcp.local_token_created {你创建了本地令牌 {target}。} interpretation.accepted {你采纳了一条解读{edited}。} interpretation.rejected {你拒绝了一条解读。} account.created {你的账户是通过邀请创建的。} account.reset {{scope, select, operator {运行此服务器的人为你设置了新口令。所有设备上的登录和已连接的应用都已登出。} other {管理员用一个链接重置了你的口令。所有设备上的登录和已连接的应用都已登出。}}} account.reset_issued {{scope, select, mine {管理员发出了一个用来重置你口令的链接。} other {你发出了一个用来重置他人口令的链接。}}} account.reset_dismissed {你关掉了关于重置的提示。} account.role_changed {{scope, select, operator {运行此服务器的人把你的角色从{fromWord}改成了{toWord}。} mine {管理员把你的角色从{fromWord}改成了{toWord}。} you {你把自己的角色从{fromWord}改成了{toWord}。} other {你把一个账户的角色从{fromWord}改成了{toWord}。}}} account.disabled {{scope, select, operator {运行此服务器的人停用了你的账户。你在所有设备上已被登出，已连接的应用也已停止。} mine {管理员停用了你的账户。你在所有设备上已被登出，已连接的应用也已停止。} you {你停用了自己的账户。} other {你停用了一个账户。它在所有设备上已被登出，已连接的应用也已停止。}}} account.enabled {{scope, select, operator {运行此服务器的人重新启用了你的账户。} mine {管理员重新启用了你的账户。} you {你重新启用了自己的账户。} other {你重新启用了一个账户。}}} account.quota_changed {{scope, select, mine {管理员更改了你的照片可占用的空间。} other {你更改了一个账户的照片可占用的空间。}}} account.purged {你移除了一个账户及其中的一切。} account.export {你下载了自己的数据。} invite.created {你创建了一个角色为{roleWord}的邀请。} invite.revoked {你撤回了一个邀请。} invite.accepted {有人接受了你发出的邀请，新账户已建立。} consent_text.create {你保存了同意书文本的第 {version} 版。} report.create {你为一次咨询生成了一份报告。} report.delete {你删除了一份报告。} retention.due {{due}没有删除任何东西：是否移除客户仍由你决定。} retention.failed {每月一次的保留期检查未能运行。} other {{action}}}',
  'mcp.audit.predictions': '{count, plural, other {创建了 # 条预测}}',
  'mcp.audit.role': '{role, select, admin {管理员} member {成员} other {{role}}}',
  'mcp.audit.due': '{count, plural, other {有 # 位客户已超过你设定的保留期。}}',
  'mcp.audit.edited': '（修改后采纳）',
  'mcp.audit.fields': '（{fields}）',
  'mcp.audit.field':
    '{field, select, scopes {权限} redaction_profile {隐私} can_see_clients {客户} rate_limit_per_min {频率限制} name {名称} other {{field}}}',
  'mcp.audit.result':
    '{result, select, ok {完成} NOT_FOUND {未找到} CONSENT_REQUIRED {已拦下：缺少授权} INVALID_ARGUMENT {已拒绝：请求有误} UNAVAILABLE {无法提供} FORBIDDEN {已拒绝：缺少权限} INTERNAL {服务器错误} other {{result}}}',
  'mcp.audit.moreIds': '{count, plural, other {另有 # 个}}',
  'mcp.audit.target':
    '{type, select, reading {占卜} entity {人物或事物} interpretation {解读} oauth_client {应用} server {服务器} user {账户} invite {邀请} report {报告} consent_text {同意书文本} other {{type}}} {id}',
  'mcp.audit.empty': '这个筛选条件下还没有记录。',
  'mcp.audit.loadFailed': '无法加载审计日志',
  'mcp.audit.more': '加载更早的记录',
  'mcp.audit.list': '事件列表，最新的在前',
  'mcp.audit.count': '{count, plural, other {显示 # 条记录}}',
  'mcp.audit.noContent': '只保存元数据：工具名称、结果代码和编号。',
  'mcp.audit.back': '设置',

  // ---- M4.1：开关、权限、权限请求（决定 11 至 16）----
  'mcp.risk.label': '{risk, select, low {低风险} medium {中等风险} high {高风险} other {{risk}}}',
  'mcp.risk.highNote': '高风险指出生资料、人生故事、性别，或写进你日记的文字。',

  'mcp.switch.label': '允许应用连接',
  'mcp.switch.hint':
    '默认关闭。关闭时，这台服务器之外的任何程序都连不上：MCP 地址和登录地址的反应就像它们根本不存在。你已创建的应用和令牌会保留，但无法使用；重新打开后，它们恢复原样。',
  'mcp.switch.offHint': '打开 MCP 之后，才能创建令牌或批准应用。',
  'mcp.switch.locked.title': '已被这台服务器的运维人员锁定',
  'mcp.switch.locked.on':
    '服务器环境里把 SESHATLAS_MCP_ENABLED 设为 true，所以不管这个开关怎么拨，MCP 都是开着的。想让开关重新作数：删掉这个变量（或留空），然后重启服务器。',
  'mcp.switch.locked.off':
    '服务器环境里把 SESHATLAS_MCP_ENABLED 设为 false，所以在这里无法打开 MCP。想让开关重新作数：删掉这个变量（或留空），然后重启服务器。',
  'mcp.switch.confirm.title': '允许应用连接吗？',
  'mcp.switch.confirm.reach':
    '打开之后，这台服务器会开放两扇门：MCP 地址（已连接的应用在这里提出请求）和登录地址（新应用在这里请求连接）。',
  'mcp.switch.confirm.safe':
    '打开本身不会共享任何内容。新应用在你于这里的授权页批准之前什么都读不到，批准后一开始也只有{defaults}。你之前创建的应用和本地令牌会恢复原样。',
  'mcp.switch.confirm.anyone':
    '打开期间，任何能访问这台服务器的人都可以注册一个应用并请求连接。每一个都要等你批准，你也随时可以再把它关掉。',
  'mcp.switch.confirm.noHttps.title': '还没有设置公开的 https 地址',
  'mcp.switch.confirm.noHttps.body':
    '没有它（SESHATLAS_PUBLIC_URL），云端的应用（claude.ai、ChatGPT、Gemini 应用）就连不到这台服务器。这台电脑上的程序仍可以，用本地令牌即可。',
  'mcp.switch.confirm.yes': '打开',
  'mcp.switch.on.done': 'MCP 已打开。应用可以请求连接；在你批准之前，没有哪个能读到任何内容。',
  'mcp.switch.off.done': 'MCP 已关闭。你的应用和令牌都保留着，但在你重新打开之前谁也用不了。',
  'mcp.switch.refreshed': '这个开关已被这台服务器的运维人员锁定。',

  // ---- MU.4：开关分两层，同意页显示当前账号 ----
  'mcp.switch.instance.label': '允许这台服务器上的应用连接',
  'mcp.switch.instance.hint':
    '默认关闭。关闭时，这台服务器之外的任何程序对这里的所有人都连不上：MCP 地址和登录地址的反应就像它们根本不存在。打开它本身不会连接任何东西：每个人还要为自己的账号打开 MCP，并亲自批准每个应用。',
  'mcp.switch.instance.offHint':
    '这个开关关闭时，这台服务器上的任何账号都不能连接应用。每个人自己的开关会保留，等你打开后再生效。',
  'mcp.switch.instance.confirm.title': '允许这台服务器上的应用连接？',
  'mcp.switch.instance.confirm.reach':
    '打开后，这台服务器会为每个账号开放两扇门：MCP 地址（已连接的应用在这里请求内容）和登录地址（新应用在这里请求连接）。',
  'mcp.switch.instance.confirm.safe':
    '打开本身不会分享任何东西。账号的主人为自己打开 MCP 之前，该账号不会被连接；应用在对应的人于同意页批准之前，什么也读不到。包括你在内，没有人能替别人批准应用。',
  'mcp.switch.instance.confirm.anyone':
    '打开期间，任何能访问这台服务器的人都可以注册应用并请求连接；每个请求都等着打开它的账号主人来决定。你随时可以再关闭它，这会让这里所有人的 MCP 立即一起关闭。',
  'mcp.switch.instance.on.done': '这台服务器已允许 MCP。每个人仍需为自己的账号打开它。',
  'mcp.switch.instance.off.done':
    '整台服务器的 MCP 已关闭。大家的应用和令牌都保留着，但在你重新允许之前谁也用不了。',
  'mcp.switch.own.label': '允许应用连接我的账号',
  'mcp.switch.own.hint':
    '默认关闭，而且只属于你：这台服务器上没有别人能替你打开。关闭时，即使服务器允许 MCP，你的应用和令牌也只是保留着、无法使用；重新打开后，它们恢复原样。',
  'mcp.switch.own.instanceOff':
    '管理员还没有允许这台服务器使用 MCP，所以暂时什么也连不上。你的选择会保留，等他们允许后生效。',
  'mcp.switch.own.confirm.title': '允许应用连接你的账号？',
  'mcp.switch.own.confirm.reach':
    '打开后，你批准的应用可以通过这台服务器的 MCP 地址读取你的日记。其他账号不受影响：每个账号有自己的开关和自己的应用。',
  'mcp.switch.own.confirm.waiting':
    '这台服务器目前不允许使用 MCP，所以在管理员允许之前什么也连不上。你的选择会保留。',
  'mcp.switch.own.on.done':
    '你的账号已打开 MCP。应用可以请求连接；在你批准之前，没有哪个能读到任何内容。',
  'mcp.switch.own.off.done':
    '你的账号已关闭 MCP。你的应用和令牌都保留着，但在你重新打开之前谁也用不了。',
  'mcp.apps.status.offOwn':
    '你的账号已关闭 MCP，所以你的应用都连不上。它们保留在下面，在你重新打开之前谁也用不了。',
  'mcp.apps.status.offInstance':
    '管理员还没有为这台服务器打开 MCP，所以所有人的应用都连不上。你的应用和令牌保留在下面。',

  'mcp.account.label': '账号',
  'mcp.account.signedIn': '当前登录：{name}（{username}）',
  'mcp.account.signedInName': '当前登录：{name}',
  'mcp.account.switch': '不是你？切换账号',
  'mcp.consent.foreign.title': '这个应用是由另一个账号添加的',
  'mcp.consent.foreign.body':
    '应用属于第一个批准它的账号，只有那个账号能再次授权它。没有分享任何内容，应用也没有任何变化。想在这个账号下使用它，请从这个账号重新添加：在这里登录的状态下，从应用那边重新发起连接。如果这不是你要用的账号，请点上面的“不是你？切换账号”。',
  'mcp.consent.closed.account':
    '请求属于打开它的那个账号。如果你本想在这里回应它，请看上面写的账号对不对。',
  'mcp.consent.off.own':
    '你的账号已关闭 MCP。这台服务器允许 MCP，但你自己的开关是关的，所以这个请求无法回应。没有分享任何内容。要连接这个应用，请先在“已连接的应用”里为你的账号打开 MCP，再从应用那边重新开始。',

  'mcp.consent.source.default': '这个应用没有说明它需要什么，所以只从最小的一组权限开始：{list}。',
  'mcp.consent.source.requested': '这个应用申请：{list}。',
  'mcp.consent.nothing': '没有任何具体权限',
  'mcp.consent.step.title': '这个应用已经有{has}，现在又申请{asks}。',
  'mcp.consent.step.body':
    '它看到的人物显示为{profile}，并且{clients}。你在下面的选择会取代目前的设置。',
  'mcp.consent.group.asked': '它申请的',
  'mcp.consent.group.default': '它一开始拥有的',
  'mcp.consent.group.has': '它已经有的',
  'mcp.consent.group.hasNote': '批准时取消勾选，就是收回。',
  'mcp.consent.group.more': '另外再给它（它没有申请这些）',
  'mcp.consent.group.moreNote': '这里一项都没有勾。只勾你想让这个应用拥有的。',
  'mcp.consent.tally':
    '{count, plural, other {你要给它 # 项权限。}}{beyond, plural, =0 {} other {其中 # 项超出了它的申请。}}{high, plural, =0 {} other {其中 # 项是高风险。}}',
  'mcp.consent.off.title': 'MCP 已关闭',
  'mcp.consent.off.body':
    'MCP 关闭期间无法回应这个请求，也没有共享任何内容。想连接这个应用：先在“已连接的应用”里打开 MCP，再从应用那边重新发起。',
  'mcp.consent.off.operator':
    '这台服务器的运维人员关闭了 MCP（SESHATLAS_MCP_ENABLED=false），所以无法回应这个请求。没有共享任何内容。',

  'mcp.tool.sentence':
    '{tool, select, get_policy {读取这台服务器给应用的使用规则} list_decks {列出你的牌组} get_deck {读取一副牌组} get_card {读取一张牌的牌义} list_spreads {列出你的牌阵} get_spread {读取一个牌阵} search_readings {搜索你的占卜} get_reading {读取你的一次占卜} get_context_bundle {连同背景信息读取一次占卜} list_entities {列出你记录的人物与事物} get_entity {读取你记录的一个人物或事物} get_astro_context {查询某一天的月相、农历和行星位置} get_entity_chart {读取某个人的农历、紫微斗数、八字和西方本命盘} get_statistics {读取你的占卜统计} list_open_predictions {列出你尚未回顾的预测和回顾提醒} add_interpretation {为一次占卜提出解读} other {使用“{name}”}}',
  'mcp.tool.resource':
    '通过地址打开{kind, select, deck {一副牌组} spread {一个牌阵} reading {一次占卜} entity {一个人物或事物} other {一项资源}}',
  'mcp.tool.prompt': '使用提示“{name}”，它会生成一次占卜的文字',

  'mcp.req.tabs': '正在等你的事项',
  'mcp.req.tab.proposals': '提出的文字',
  'mcp.req.tab.requests': '权限请求',
  'mcp.req.lead':
    '你批准过的应用想做一件没有权限的事，被拒绝了。在你回应之前什么都不会改变，也可以先放着。',
  'mcp.req.count':
    '{count, plural, =0 {没有应用在请求更多权限。} other {有 # 个应用在请求更多权限。}}',
  'mcp.req.empty.title': '没有应用在请求更多权限。',
  'mcp.req.empty.body':
    '你连接的应用被拒绝某件事时，会出现在这里，由你决定。新应用一开始只有{defaults}。',
  'mcp.req.loadFailed': '无法加载权限请求',
  'mcp.req.showAnswered': '同时显示我已经回应过的请求',
  'mcp.req.refused': '它尝试{action}时被拒绝了。',
  'mcp.req.seen': '{count, plural, other {共出现 # 次}}，最近一次在 {when}。',
  'mcp.req.needs': '它需要',
  'mcp.req.holds': '它现在可以使用',
  'mcp.req.holdsNone': '暂时没有',
  'mcp.req.review': '查看',
  'mcp.req.reviewLabel': '查看 {name} 的请求',
  'mcp.req.status':
    '{status, select, pending {等你回应} granted {已允许} denied {已拒绝} other {{status}}}',
  'mcp.req.muted': '你选择了在 {when} 之前不再询问。',
  'mcp.req.list': '请求更多权限的应用',

  'mcp.perm.title': '{name} 请求更多权限',
  'mcp.perm.intro': '尝试{action}，因为没有相应的权限而被拒绝了。',
  'mcp.perm.seen': '{count, plural, other {它一共尝试了 # 次}}，最近一次在 {when}。',
  'mcp.perm.needs': '它需要的权限',
  'mcp.perm.needsLead': '勾选你愿意给的，其余取消勾选。',
  'mcp.perm.holds': '它已经可以使用：{list}。',
  'mcp.perm.more': '另外再给它（它没有申请这些）',
  'mcp.perm.moreNote': '这里一项都没有勾。你勾选的，会和上面的一起给出。',
  'mcp.perm.high': '你即将允许高风险的权限：{list}。只有在你信任这个应用时才允许。',
  'mcp.perm.allowWhat':
    '允许之后，它在下一次调用时就能使用，不需要重新登录。你随时可以在“设置”的“权限”里收回。',
  'mcp.perm.denyWhat':
    '拒绝之后它仍被拒绝，下次再尝试时会再问你。“拒绝，且 24 小时内不再询问”会让它保持被拒绝，并且一天内不再排队等你。',
  'mcp.perm.tally': '{count, plural, =0 {没有勾选任何权限。} other {“允许”会给它 # 项权限。}}',
  'mcp.perm.allow': '允许',
  'mcp.perm.deny': '拒绝',
  'mcp.perm.mute': '拒绝，且 24 小时内不再询问',
  'mcp.perm.later': '关闭这个窗口，就是稍后再决定。',
  'mcp.perm.allowed':
    '{name} 现在可以使用{list}。下一次调用就会生效，不需要重新登录。你随时可以在“设置”的“权限”里收回。',
  'mcp.perm.seePermissions': '查看权限',
  'mcp.perm.denied': '已拒绝。{name} 仍然被拒绝。',
  'mcp.perm.muted': '已拒绝。{name} 仍然被拒绝，24 小时内不会再排队等你。',
  'mcp.perm.closed': '这个请求已经回应过了，列表已刷新。',

  'mcp.ov.title': '权限',
  'mcp.ov.lead':
    '每个已连接的应用可以做什么，一项一项列出来。修改从应用的下一次调用开始生效，不需要重新登录。',
  'mcp.ov.defaults':
    '新应用一开始只有{list}。再多的都是你给的：批准应用时、在权限请求里，或者在这里。',
  'mcp.ov.empty.title': '还没有连接任何应用',
  'mcp.ov.empty.body':
    '连接应用之后，这一页会显示它可以做什么，也可以在这里修改。你不说允许，就什么都不允许。',
  'mcp.ov.loadFailed': '无法加载权限',
  'mcp.ov.apps': '已连接的应用',
  'mcp.ov.list': '{name} 的权限',
  'mcp.ov.waiting': '{count, plural, other {有 # 个请求在等你}}',
  'mcp.ov.state':
    '{state, select, granted {已允许} waiting {已提出请求，等你回应} denied {提出过，你拒绝了} asked {申请过，未允许} never {从未申请} other {{state}}}',
  'mcp.ov.use': '最近使用：{when}；共 {count, plural, other {# 次调用}}',
  'mcp.ov.useNone': '还没有使用过',
  'mcp.ov.grant': '允许',
  'mcp.ov.grantLabel': '允许 {name} 使用“{perm}”',
  'mcp.ov.revoke': '收回',
  'mcp.ov.revokeLabel': '从 {name} 收回“{perm}”',
  'mcp.ov.review': '回应请求',
  'mcp.ov.reviewLabel': '回应请求：{name}，{perm}',
  'mcp.ov.lastOne': '应用至少要保留一项权限。想彻底切断 {name}，请在“已连接的应用”里撤销它。',
  'mcp.ov.granted': '{name} 现在可以使用“{perm}”，下一次调用就会生效。',
  'mcp.ov.revoked': '{name} 不能再使用“{perm}”了。从它的下一次调用开始生效，它已持有的令牌也一样。',
  'mcp.ov.confirm.title': '允许高风险的权限吗？',
  'mcp.ov.confirm.body': '{name} 将可以使用“{perm}”。{what}',
  'mcp.ov.confirm.yes': '允许',
  'mcp.ov.closed': '这个请求已经回应过了，列表已刷新。',

  'mcp.high.title': '要给 {name} 很大的权限吗？',
  'mcp.high.lead': '{count, plural, other {{name} 将可以使用以下高风险权限：}}',
  'mcp.high.yes': '{count, plural, other {是的，给它}}',
  'mcp.high.back': '返回',
  'mcp.high.undo': '它下一次调用就能用上。你可以随时在“设置”的“权限”里收回。',

  'mcp.never.title': '任何应用永远不能做的事',
  'mcp.never.lead':
    '一份很短的清单，大多是玩笑：这些权限不存在，也永远不会存在。开关是画上去的，谁都拨不开，你也不行。',
  'mcp.never.denied': '永远拒绝',
  'mcp.never.real': '这条不是玩笑。真的。',
  'mcp.never.realSr': '这是一条真正的规则。',
  'mcp.never.aside': '这里的其他条目都是装饰，只有这一条是承重墙。',
  'mcp.never.list': '并不存在的权限',
  'mcp.never.name':
    '{id, select, lunch {帮你做午饭} lawn {帮你修剪草坪} plants {帮你给植物浇水} shelf {把你的书架按颜色重新排列} mother {替你接妈妈的电话} sheets {帮你叠带松紧的床单} card {替你抽牌或选牌} other {{id}}}',
  'mcp.never.line':
    '{id, select, lunch {Seshatlas 没有厨房，连上来的应用也没有。} lawn {草有它自己的想法，你自己去听吧。} plants {你的绿萝只愿意跟你本人谈这件事。} shelf {书脊留在你放的位置。彩虹书架是人类才能做的决定。} mother {她想听到的是你的声音，不是一个模仿得很像的声音。} sheets {有些难题，注定要留给我们自己。} card {Seshatlas 只记录你亲手抽出的牌：它自己，以及任何连接它的应用，都不会替你抽牌、洗牌或选牌。} other {}}',

  'mcp.pending.confirmTitle': '采纳这条解读吗？',
  'mcp.pending.confirmLead': '采纳之后，它就成为你记录的一部分。具体会这样：',
  'mcp.pending.confirm.adds':
    '文字会加到占卜“{reading}”里，标明由 {author} 撰写，经由应用 {app} 送来。',
  'mcp.pending.confirm.addsEdited':
    '你修改后的文字会加到占卜“{reading}”里。它仍然标明由 {author} 撰写，经由应用 {app} 送来。',
  'mcp.pending.confirm.predictions':
    '{count, plural, =0 {不会创建预测或回顾提醒：它的结构化部分里没有。} other {会根据它的结构化部分创建 # 条预测和对应的回顾提醒。}}',
  'mcp.pending.confirm.predictionsEdited':
    '预测和回顾提醒来自你的文字末尾的结构化部分；如果没有，就创建卡片上列出的那些（{count} 条）。',
  'mcp.pending.confirm.visible':
    '从那以后，它会出现在搜索、导出和统计里，可以读取你占卜的应用也能看到它。',
  'mcp.pending.confirm.yes': '采纳',
  'mcp.pending.confirm.yesEdited': '采纳修改后的文字',

  // ---- M4.1b：高权限从不预先勾选；应用来自哪里（决定 18、19；ADR-0035） ----
  'mcp.scope.askedPowerful': '应用申请了这一项。它的权力很大：只有确实想给时才勾选。',
  'mcp.consent.powerful':
    '{count, plural, other {应用申请了 # 项高权限。}}{unticked, plural, =0 {它们是你自己勾选的。} other {其中 # 项没有勾选。只勾选你确实想给的。}}',
  'mcp.consent.approveOff': '“批准”不可用，因为没有勾选任何权限。请至少勾选一项，或选择“拒绝”。',
  'mcp.perm.allowOff': '“允许”不可用，因为没有勾选任何权限。请勾选你愿意给的，或选择“拒绝”。',

  'mcp.from.title': '这个应用从哪里来',
  'mcp.from.registered': '注册时间',
  'mcp.from.approved': '首次批准',
  'mcp.from.notYetFirst': '还没有：现在批准就是第一次',
  'mcp.from.notYet': '未批准',
  'mcp.from.lastUsed': '最近使用',
  'mcp.from.never': '从未',
  'mcp.from.where': '注册来源',
  'mcp.from.network': '网络 {network}',
  'mcp.from.thisComputer': '这台电脑（{network}）',
  'mcp.from.unknown': '未知（没有记录）',
  'mcp.from.sends': '返回到',
  'mcp.from.hint':
    '网络只是一个提示，不能证明应用是谁：任何人都可以从任何地方注册应用。这里只保留大致的网络，从不保存完整地址。服务器前面的代理会显示成它自己的网络，或显示成“这台电脑”，除非服务器已设置为信任它。',
} satisfies Catalog<typeof en>;
