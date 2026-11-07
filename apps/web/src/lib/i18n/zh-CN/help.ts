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

  'help.app.bundle.term': '导出内容',
  'help.app.bundle.short': '从一次占卜整理出来的文字，方便你自己粘贴给 AI 助手。',
  'help.app.bundle.body':
    '导出内容包含问题、各位置上的牌、你的笔记，以及你勾选的其他背景资料。发出之前，你可以先读一遍。\n\n应用不会替你发送任何东西。由你复制，或存成文件，**每一次导出都会记录**在这次占卜名下。',

  'help.app.redaction.term': '脱敏',
  'help.app.redaction.short':
    '导出内容离开应用之前，先隐去其中人物的名字。已保存的占卜不会被改动。',
  'help.app.redaction.body':
    '共有三个级别：\n\n- **不处理**：保持你写下的原样。\n- **人物用化名**：名字换成替代称呼。\n- **移除人物**：略去他们的资料。\n\n你的默认设置或某个人的同意书若要求更严格，就以更严格的为准，而不是你在这里选的。',

  'help.app.scope.term': '权限',
  'help.app.scope.short': '应用可以申请的一种访问，例如读取你已确认的解读。给哪些由你决定。',
  'help.app.scope.body':
    '应用刚连接时，只有一小组不含个人内容的权限。需要更多时，它会来申请，由你逐项同意或拒绝。\n\n最敏感的权限不会替你预先勾选。',

  'help.app.pending.term': '待确认',
  'help.app.pending.short': '应用提出、正等你决定的文字。你确认之前，它在任何地方都不算数。',
  'help.app.pending.body':
    '待确认期间，这段文字不会进入占卜记录、搜索、导出内容和统计。确认时会再请你确认一次。',

  'help.app.export-record.term': '导出记录',
  'help.app.export-record.short':
    '每次你复制或保存导出内容时，应用留下的一条记录：何时、去了哪里、用了哪种脱敏。',
  'help.app.export-record.body':
    '有了这条记录，你就能看到哪些内容离开过应用，贴回来的答复也可以指向它所回应的那次导出。记录保存在这次占卜名下。',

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

  'help.app.prediction.term': '预测',
  'help.app.prediction.short':
    '你或 AI 助手写下的一句话（可带时间范围），留作日后核对。Seshatlas 自己从不做预测。',
  'help.app.prediction.body':
    '它来自你保存的某条解读，或由你手动添加。它的**回顾日期**会让它出现在“待回顾”里；如果你开启了日历订阅，也会出现在日历中。\n\n到时候，你用自己的话记录实际发生了什么。结果如何，只有你来判断。',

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
} satisfies Catalog<typeof en>;
