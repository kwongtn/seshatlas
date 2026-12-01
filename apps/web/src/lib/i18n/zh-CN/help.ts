import type { Catalog } from '../catalog-types.js';
import type en from '../en/help.js';

export default {
  'help.open': '关于“{term}”',
  'help.close': '关闭',
  'help.more': '更多',
  'help.less': '收起',
  'help.moreOf': '更多关于“{term}”',
  'help.from': '来源：{from}。',
  'help.from.app': '本应用',
  'help.footer': '这里只解释词语，不解读你的牌。',
  'help.footer.chart': '这里只解释词语，不解读你的命盘。',

  'help.pack.spread': '关于这个牌阵',
  'help.pack.deck': '关于这个牌组',
  'help.pack.from': '来自卡包：{name}',
  'help.pack.written': '由卡包作者撰写，原文照录，不是 Seshatlas 写的。',

  'help.chart.legend': '这些符号是什么意思？',
  'help.chart.group.planet': '行星与日月',
  'help.chart.group.point': '计算点',
  'help.chart.group.asteroid': '小天体',
  'help.chart.group.angle': '轴点',
  'help.chart.group.sign': '星座',
  'help.chart.group.aspect': '相位',
  'help.chart.group.house-system': '宫位制',
  'help.chart.group.motion': '视运动',
  'help.chart.group.ziwei-palace': '宫位',
  'help.chart.group.ziwei-star': '星曜',
  'help.chart.group.ziwei-hua': '四化',
  'help.chart.group.bazi-pillar': '四柱',
  'help.chart.group.bazi-stem': '天干',
  'help.chart.group.bazi-branch': '地支',
  'help.chart.group.bazi-ten-god': '十神',
  'help.chart.group.bazi-element': '五行',
  'help.chart.group.bazi-nayin': '纳音',
  'help.chart.group.bazi-stage': '十二长生',
  'help.chart.group.bazi-concept': '表头与标题',
  'help.chart.group.bazi-solar-term': '节气',
  'help.chart.group.meso': '中美洲历法',
  'help.chart.group.fengshui': '风水',
  'help.chart.group.vedic': '吠陀占星',
  'help.chart.group.numerology': '数字命理',
  'help.chart.group.hebrew': '希伯来历',
  'help.chart.group.kp': 'KP（Krishnamurti Paddhati）',
  'help.chart.group.element': '元素',
  'help.chart.group.modality': '模式',
  'help.chart.group.human-design': '人类图',

  'help.app.bundle.term': '导出内容',
  'help.app.bundle.short': '从一次占卜整理出来的文字，方便你自己粘贴给 AI 助手。',
  'help.app.bundle.body':
    '导出内容包含问题、各位置上的牌、你的笔记，以及你勾选的其他背景资料。发出之前，你可以先读一遍。\n\n应用不会替你发送任何东西。由你复制，或存成文件，**每一次导出都会记录**在这次占卜名下。',

  'help.app.pending.term': '待确认',
  'help.app.pending.short': '应用提出、正等你决定的文字。你确认之前，它在任何地方都不算数。',
  'help.app.pending.body':
    '待确认期间，这段文字不会进入占卜记录、搜索、导出内容和统计。确认时会再请你确认一次。',

  'help.app.orientation.term': '朝向',
  'help.app.orientation.short':
    '抽到牌时它摆放的方式，以旋转的度数记录。哪些度数叫什么名字（例如正位），由牌组决定。',
  'help.app.orientation.body':
    '应用按你设定的度数记录旋转：0° 是牌正立，角度顺时针增大。\n\n有的牌组只区分正位和逆位，有的完全没有朝向；也有的把圆分成若干**区间**，每个区间是一段度数并有自己的名称，在表盘上画成一段弧。打开“吸附到区间中心”后，牌会跳到区间的正中，而不是停在精确的角度上。你也可以直接输入度数。\n\n名称是由度数推算出来的，所以记录下来的始终是度数。',

  'help.app.method.term': '占卜方法',
  'help.app.method.short':
    '你记录的占卜种类，例如塔罗、雷诺曼、扑克牌、卢恩符文或易经。每种方法有自己录入牌或起卦结果的方式。',
  'help.app.method.body':
    '每种方法都来自一个**占卜方法包**，它告诉应用这一类占卜该如何录入和显示。方法包会指明一个*适配器*，也就是应用里负责处理它的那部分程序。\n\n同一种方法可以有多个方法包。新的占卜使用你在“设置 → 卡包”里选的那个；已经保存的占卜仍然沿用保存时的方法包。',

  'help.app.revision.term': '修订',
  'help.app.revision.short':
    '一次占卜记录的带编号的旧版本。修改时间、地点、问题、牌组、牌阵、牌或起卦结果时，会保留一个修订。',
  'help.app.revision.body':
    '修改笔记、标签和照片不会产生修订。占卜页的“历史”列出各个修订，如果你写过原因，也会一并显示。\n\n解读会记住它所针对的修订，所以你能看出它是针对哪个旧版本的抽牌记录写的。',

  'help.app.interpretation.term': '解读',
  'help.app.interpretation.short':
    '针对一次占卜写下的文字：可以是你自己写的，是从 AI 助手那里粘贴来的回复，也可以是某个应用提出的。每一条都记着作者。',
  'help.app.interpretation.body':
    '一次占卜可以有多条解读，还能并排比较。模型的回复保持粘贴时的样子，只有你自己写的才能编辑。\n\n应用提出的文字在你确认之前是**待确认**的。',

  'help.app.calendar-context.term': '历法与天象',
  'help.app.calendar-context.short':
    '根据占卜的时间推算出来的事实，例如农历日期和月相。它们是计算结果，不是解读。',
  'help.app.calendar-context.body':
    '它们会和占卜一起保存，点“重新计算”可以再算一遍。运行哪些计算模块由运行服务器的人决定，不在设置里选。',

  'help.app.meaning-layers.term': '含义从哪里来',
  'help.app.meaning-layers.short':
    '一张牌的含义由几层叠成：牌组自带的文字、牌义叠加包，以及你自己的笔记。每一部分都会标明它来自哪一层。',
  'help.app.meaning-layers.body':
    '后面的层盖在前面的层上：先是牌组，然后是**牌义叠加包**（别人写好、叠加在牌组之上的含义），最后是**你自己的含义**，你可以在这个页面里写。\n\n你写的内容不会改动牌组。删掉它，牌组原来的文字就回来了。',

  'help.app.pack.term': '卡包',
  'help.app.pack.short':
    '给应用增加内容的一组文件：牌组、牌阵、牌义、提示词或占卜方法。其中一些是内置的。',
  'help.app.pack.body':
    '卡包是一个文件夹或 .zip，里面是 YAML 文件和图片。安装之前，应用会先检查全部内容。你可以在“设置 → 卡包”里添加自己的卡包。\n\n- **牌组**：全部的牌。\n- **牌阵**：各个位置和它们的布局。\n- **牌义叠加**：叠加在某个牌组之上的含义。\n- **提示词**：拼成给模型的文字时用到的指令块。\n- **占卜方法**：某一种占卜所需的数据。',

  'help.app.licence.term': '许可协议',
  'help.app.licence.short':
    '卡包作者对使用其中文件所给出的条件，用简短的 SPDX 代码表示，例如 MIT 或 CC0-1.0。应用显示的是卡包自己声明的内容。',

  'help.app.position-stack.term': '可叠放',
  'help.app.position-stack.short': '同一个牌阵位置上是否可以放不止一张牌。',

  'help.app.stats-pool.term': '牌池',
  'help.app.stats-pool.short':
    '放在一起统计的牌。同一种方法、牌数相同的牌组共用一个牌池，所以牌名对得上的两副牌会算作一个。',
  'help.app.stats-pool.body':
    '每个牌池有自己的期望值，因为一张牌出现的机会取决于整副牌有多少张。78 张的牌池和 36 张的牌池不会混在一起。\n\n牌名使用通用名称的牌组（比如两副塔罗）会一起统计，其他牌组则各算各的。',

  'help.app.stats-expected.term': '期望值',
  'help.app.stats-expected.short':
    '如果牌池里每张牌的机会均等，每张牌应出现的次数：统计的牌数除以整副牌的张数。',
  'help.app.stats-expected.body': '它只是用来对照旁边次数的尺子，并不是对未来抽牌的任何说法。',

  'help.app.stats-ratio.term': '与期望值之比',
  'help.app.stats-ratio.short':
    '一张牌出现的次数除以它的期望值。1 表示和平均分布一样多，2 表示是平均分布的两倍。',

  'help.app.stats-p-value.term': 'p 值',
  'help.app.stats-p-value.short':
    '假设每张牌机会均等，一个次数有多不寻常；用精确的双侧二项检验算出。数值越小，这个次数越不寻常。',
  'help.app.stats-p-value.body':
    '牌池里的每张牌都做了检验，所以大约每 20 张就有 1 张纯属偶然也会通过（p 值低于 0.05）。\n\n这里“反复出现”的规则还要求至少出现 2 次、且达到期望值的两倍。它只是关于你记录的经验法则，并不说明某张牌为什么会出现。',

  'help.app.stats-n.term': '样本量 (n)',
  'help.app.stats-n.short':
    '这个牌池里统计的牌数：所选占卜里摆出的每一张牌，重复出现的牌每次都算。',

  'help.app.reading-roles.term': '问卜者、占卜者、被提及',
  'help.app.reading-roles.short':
    '一个条目和一次占卜的关联方式。问卜者：这次占卜是为谁做的。占卜者：由谁来占卜。被提及：在文字里用 @ 点了名。',
  'help.app.reading-roles.body':
    '在占卜表单里，前两项叫“为谁占卜”和“占卜者”，记录或编辑占卜时设定。“被提及”来自在问题或笔记里写 @名字，或把条目添加为标签。\n\n同一个条目在同一次占卜里可以有多个角色。它的页面会列出它出现过的所有占卜。',

  'help.app.tokens.term': 'Token',
  'help.app.tokens.short':
    '语言模型计算文字量的单位，大致相当于一个短词或几个字母。Token 预算是你给导出内容设定的篇幅上限。',
  'help.app.tokens.body':
    'Seshatlas 根据文字长度估算 token：大约每四个拉丁字母算一个，每三个汉字算两个。这只是估算，不是精确计数，模型的算法可能不同。\n\n导出内容超出预算时，会按这个顺序删减：相关占卜，然后是人物的故事、牌的文字、位置含义和之前的回复。导出内容里会有一行说明删减了什么。',

  'help.app.template.term': '提示词模板',
  'help.app.template.short':
    '放在导出内容开头的指令，由若干指令块按你选的顺序组成。内置模板不会被改动，你可以保存自己的副本。',
  'help.app.template.body':
    '**指令块**是一小段指令文字：角色设定、占卜方法、问题、输出格式或护栏。模板就是按顺序排好的指令块，块里可以有占位符，生成导出内容时会用这次占卜的内容填上。\n\n保存会生成新版本。旧版本都保留，每次导出也会记下它用的是哪一版。你自己的模板和指令块保存在你自己的提示词卡包里，它会进入镜像。',

  'help.app.trailer.term': '尾注',
  'help.app.trailer.short':
    'AI 回复末尾的一小段 JSON，以 seshatlas_trailer 标记，用应用能读取的格式列出回复的摘要、主题和预测。',
  'help.app.trailer.body':
    '内置的输出指令块会要求模型这样结尾。你粘贴时，Seshatlas 在本设备上读取这段内容，而**回复本身会按粘贴的原样保存**。\n\n没有这段内容，或这段内容无法读取时，回复照样保存，只是不会从中提取预测。你之后可以手动添加预测。',

  'help.app.open-loop.term': '待回顾',
  'help.app.open-loop.short':
    '还在等你记录结果的预测。它的回顾日期一过，或在未来七天内，就会出现在这里。',
  'help.app.open-loop.body':
    '记录结果后，它就会从列表中消失。没有回顾日期的预测不会出现在这里。\n\n同样的回顾日期还可以通过日历订阅出现在你的日历应用里。',

  'help.app.ics-feed.term': '日历订阅',
  'help.app.ics-feed.short':
    '一个私密的网址，日历应用可以订阅它。每条等待回顾的预测，在里面都是一个 30 分钟的日程；与客户的每次咨询也是一个日程。',
  'help.app.ics-feed.body':
    '每个回顾日程的标题都是“Seshatlas check-in”，并带有指向那次占卜的链接；预测的文字本身不在订阅内容里。每个咨询日程的标题是“Seshatlas session”，带有指向那次咨询的链接，时长与你记录的一致（没记录时为 30 分钟），里面没有姓名、问题、费用或摘要。\n\n这个网址里含有一个秘密：任何拿到它的人都能读到订阅内容。如果不慎外泄，请重新生成一个。你的日历应用必须能访问到这台服务器才能订阅。',

  'help.app.follow-up.term': '后续记录',
  'help.app.follow-up.short':
    '你事后补写的一条记录，说明实际发生了什么，包含你自己对结果的判断，还可以打分。只有你自己能写。',
  'help.app.follow-up.body':
    '它可以针对某一条预测，也可以针对整次占卜。结果由你来选：发生了、部分发生、没有发生或不确定。统计和筛选都按你记录的来计。',

  'help.app.export-record.term': '导出记录',
  'help.app.export-record.short':
    '每次有导出内容离开应用，应用都会留下一条记录：何时、去了哪里（复制、下载，或发给已连接的应用）、哪种导出内容、用了哪种脱敏和哪个模板。',
  'help.app.export-record.body':
    '有了这条记录，你就能看到哪些内容离开过应用，贴回来的回复也可以指向它所回应的那次导出。记录保存在这次占卜名下。',

  'help.app.prediction.term': '预测',
  'help.app.prediction.short':
    '你或 AI 助手写下的一句话（可带时间范围），留作日后核对。Seshatlas 自己从不做预测。',
  'help.app.prediction.body':
    '它来自你保存的某条解读，或由你手动添加。它的**回顾日期**是时间范围的结束日；没有时间范围时，是占卜后的第 21 天（回复也可以自己指定）。到了那一天，它会出现在“待回顾”里；如果你开启了日历订阅，也会出现在日历中。\n\n到时候，你用自己的话记录实际发生了什么。结果如何，只有你来判断。',

  'help.app.redaction.term': '脱敏',
  'help.app.redaction.short':
    '导出内容离开应用之前，先隐去其中人物的名字。已保存的占卜不会被改动。',
  'help.app.redaction.body':
    '共有三个级别：\n\n- **不处理**：保持你写下的原样。\n- **人物使用化名**：名字换成“Person A”这样的替代称呼。默认还会去掉邮箱、电话和地点，出生日期只保留年和月。\n- **移除人物信息**：略去关于人物的部分，每次提到他们时改成“[一位同事]”这样的角色词。\n\n你的默认设置或某个人的同意书若要求更严格，就以更严格的为准，而不是你在这里选的。',

  'help.app.mcp.term': 'MCP',
  'help.app.mcp.short':
    '模型上下文协议：AI 程序向服务器查询信息、并向它提交文字的一种通用方式。Seshatlas 可以为你批准的程序充当这样的服务器。',
  'help.app.mcp.body':
    '在你到“设置 → 已连接的应用”里打开它之前，它是**关闭**的。打开之后，程序可以申请连接。在你批准之前它什么也读不到，批准之后也只能读到你允许的部分。\n\n这台电脑上的程序（比如 Claude Desktop 或 Claude Code）可以用**本地令牌**连接。云端应用（比如 claude.ai、ChatGPT 或 Gemini 应用）则要求你的服务器有公开的 https 地址。',

  'help.app.risk-level.term': '风险级别',
  'help.app.risk-level.short':
    '一项权限让应用能看到或做到多少：低、中等或高。高风险的权限不会替你预先勾选。',
  'help.app.risk-level.body':
    '- **低风险**：牌组、牌阵和牌义，以及历法与天象。\n- **中等风险**：你的占卜、你记录的人物，以及统计。\n- **高风险**：人物的出生资料、故事和性别，以及向你的待确认队列提交文字。\n\n高风险权限需要你自己有意去勾选，给出之前 Seshatlas 还会请你确认。',

  'help.app.scope.term': '权限',
  'help.app.scope.short': '应用可以申请的一种访问，例如读取你已确认的解读。给哪些由你决定。',
  'help.app.scope.body':
    '界面里把 scope 叫作**权限**。应用刚连接时，只有一小组不含个人内容的权限。需要更多时，它会来申请，由你逐项同意或拒绝。\n\n最敏感的权限不会替你预先勾选。',

  'help.app.redirect-address.term': '回调地址',
  'help.app.redirect-address.short':
    '你回应连接请求之后，浏览器被送回的地址。它是应用注册时提供的。',
  'help.app.redirect-address.body':
    'Seshatlas 只会把你送到应用注册过的那个地址。如果服务器给出的是另一个地址，这个页面就留在原地。\n\n对于本机上的地址，默认任何端口都可以（运行服务器的人可以关掉这一点）；地址的其余部分必须完全一致。',

  'help.app.age-encryption.term': 'age 加密',
  'help.app.age-encryption.short':
    '一种小巧、通用的文件加密方式，用一对密钥锁住文件。新的备份用你的公钥加密，只有你的私钥能打开。',
  'help.app.age-encryption.body':
    '服务器只保存**公钥**（以 age1 开头），由运行服务器的人通过 SESHATLAS_BACKUP_AGE_RECIPIENT 设置。私钥始终在你手里，所以磁盘或备份文件夹被偷走也读不出内容。\n\n请妥善保管私钥：没有它，加密的备份就打不开。你可以用 seshatctl 命令行工具或标准的 age 工具来打开。',

  'help.app.mirror.term': '纯文件镜像',
  'help.app.mirror.short':
    '把你的日记存成数据文件夹里普通的 Markdown 和 YAML 文件，按需写出，夜间任务也会写。不用 Seshatlas 也能读。',
  'help.app.mirror.body':
    '它可以用来重建数据库，但它不是备份压缩包：备份是另外的文件，可以加密，而且不包含镜像。\n\n镜像文件是明文，所以任何能打开数据文件夹的人都能读到。',

  'help.app.search-words.term': '搜索如何匹配',
  'help.app.search-words.short':
    '你输入的每个词都必须出现在这次占卜里，顺序不限。词的一部分也算匹配，没有任何特殊语法。',
  'help.app.search-words.body':
    '输入会按空格拆成词，只取前 16 个。引号、OR、* 之类的符号按你输入的原样去搜，不当作运算符。\n\n搜索范围包括问题、笔记、标签、牌名、你留下的解读，以及占卜里提到的人物和事物。仍在等你确认的解读不会被搜索。',

  'help.app.tags.term': '标签',
  'help.app.tags.short': '你给一次占卜贴上的简短标记，方便以后找到它。输入后按回车或逗号即可添加。',
  'help.app.tags.body':
    '标签一律小写，空格会变成短横线，所以“Work trip”会存成 work-trip。搜索能找到标签，时间线能按标签筛选，统计也会按标签计数。',

  'help.app.saved-filter.term': '已保存的筛选',
  'help.app.saved-filter.short':
    '你用一个名字保存下来的一组时间线筛选条件。它出现在时间线上方，点一下就能再次套用同样的条件。',
  'help.app.saved-filter.body':
    '筛选条件生效时，用“保存筛选”存下它。可以点这里的关闭按钮删除，也可以到“设置 → 已存筛选”里删除。删除已存筛选不会影响任何占卜。',

  // 学习部分（M8.5 L8a，ADR-0099）：实验室里的用词，当作本应用的用词来解释。只说明一个词是什么，不说明某个位置、某一层或某种关系意味着什么（P2）。中文层名按字面注释。
  'help.app.learn-sandbox.term': '沙盒',
  'help.app.learn-sandbox.short':
    '一个可以改动数值、观察星盘变化的地方。示例人物是虚构的，这里不保存任何内容，数字由你自己的服务器算出。',
  'help.app.learn-sandbox.body':
    '**沙盒人物**和名为 Sampleton 的地点都是虚构的，背后没有真实的人。\n\n输入的数值只发往你自己的服务器用于计算，不存储、不导出，也不属于你的记录。\n\n实验室只展示星盘怎样算出来，从不说明某个位置或某一层意味着什么。',

  'help.app.learn-live.term': '跟随时钟',
  'help.app.learn-live.short':
    '实验室跟随时钟时，场景时间随本设备上的真实时间移动。碰任何控件就停止跟随，“跟随当前时间”可以恢复。',
  'help.app.learn-live.body':
    '“现在”取自本设备的时钟和时区；设备时钟不准，现在就不准。\n\n实时场景不是每走一格就向服务器要一次数据。它读取已经持有的数字，只在快用完时才再要一些。\n\n指向实时场景的链接在打开的那一刻实时运行。“固定此刻”把场景定在它当前显示的时刻。',

  'help.app.learn-ghost.term': '幽灵层',
  'help.app.learn-ghost.short':
    '你固定下来的那张星盘，淡淡地画在实时星盘之下，每个旧位置到新位置之间有一条短线。',
  'help.app.learn-ghost.body':
    '画出的第一张星盘自动固定下来。“把当前星盘设为幽灵层”让屏幕上的星盘成为新的幽灵层。\n\n位置表里有一列给出每个天体自幽灵层以来移动了多少，精确到度分秒。这是同一次计算得出的两张星盘之间的对比。',

  'help.app.learn-settle.term': '插值与精确数字',
  'help.app.learn-settle.short':
    '控件移动时，数字取自服务器已算出的点之间。停下四分之一秒后，服务器自己的精确数字取而代之。',
  'help.app.learn-settle.body':
    '服务器按固定步长计算天空，浏览器在这些点之间读取，所以星盘能平滑移动。与服务器自己的数字相比，天体的差异小于千分之一度，轴点和宫头小于千分之二度。\n\n表格上方的标签说明当前显示的是哪一种。',

  'help.app.learn-what-if-offset.term': '假设的 UTC 偏移',
  'help.app.learn-what-if-offset.short':
    '一种教学模式：用相对 UTC 的固定偏移代替时区，看同一个钟面读数怎样变成不同的时刻。',
  'help.app.learn-what-if-offset.body':
    '真实的时区有自己的历史：偏移多年来变过，也可能随夏令时变化。假设偏移只是相对 UTC 的一个固定小时数，没有历史。它不是一个地点。',

  'help.app.learn-ziwei-layers.term': '层（大限至流时）',
  'help.app.learn-ziwei-layers.short':
    '每一层都是从出生命盘起算的一个时间段：大限、小限（按年龄）、流年、流月、流日、流时。字面意思：流是流动，限是界限。',
  'help.app.learn-ziwei-layers.body':
    '选择一层，十二宫就从该层自己的起始宫重新命名，并显示该层的四化。\n\n月、日、时的单位是服务器写出的列表，所以闰月或按节划分的月份在这里不需要日历运算。\n\n实验室只展示每一步落在哪个宫、哪颗星上，不说明它们意味着什么。',

  'help.app.learn-bazi-layers.term': '层（大运至流时）',
  'help.app.learn-bazi-layers.short':
    '大运、小运（按年龄）、流年、流月、流日、流时各自在四个本命柱之下加上一柱。字面意思：流是流动，运是运行。',
  'help.app.learn-bazi-layers.body':
    '每一层的柱是取自该时期历法的一个天干和一个地支。它的十神说明它的天干与日主之间的关系。按节划分的月份不是 30 天，年在立春更替；服务器给出的列表带有准确的分界。\n\n实验室只展示这些柱和它们的名称，不说明它们意味着什么。',

  'help.app.learn-extension-layers.term': '流分与流秒',
  'help.app.learn-extension-layers.short':
    '按类比做出的更细的层：把一个时辰分成 12 段、每段 10 分钟（流分），再把每段分成 12 小段、每段 50 秒（流秒）。并非通行做法，也没有古典出处。',
  'help.app.learn-extension-layers.body':
    '它们重复生成流时的那条规则：一个上层时段分成十二个下层时段，每个对应一个宫，从上层所在的宫数起。默认关闭。\n\n这条规则只用钟面时间：不看日出，也不看纬度。流秒比任何记录下来的出生时间都更细。这里只演示分层规则怎样重复，并不表示这些层成立或不成立。',

  'help.app.rectify-rectification.term': '出生时间反推',
  'help.app.rectify-rectification.short':
    '根据你能提供的事实（证件、日期、你记得的事）缩小存疑或未知的出生时间。结果是一组时间窗。',
  'help.app.rectify-window.term': '时间窗',
  'help.app.rectify-window.short':
    '一段有起点和终点的时间，你提供的所有事实在其中可以同时成立。它是一个范围，不是某一分钟。',
  'help.app.rectify-feasible.term': '可行时间',
  'help.app.rectify-feasible.short':
    '仍然符合你全部回答的时间总长。每个回答都可能使它缩短；错误的回答可能把真正的时间排除掉。',
  'help.app.rectify-civil-time.term': '民用时间规则',
  'help.app.rectify-civil-time.short':
    '把钟面读数换算成确切时刻的规则：时区、夏令时，以及标准时间出现之前的地方平时。过去的规则因地因年而异。',
} satisfies Catalog<typeof en>;
