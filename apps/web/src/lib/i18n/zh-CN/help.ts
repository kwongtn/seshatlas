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
} satisfies Catalog<typeof en>;
