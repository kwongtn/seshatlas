import type { Catalog } from '../catalog-types.js';
import type en from '../en/professional-settings.js';

export default {
  'professionalSettings.title': '专业功能',
  'professionalSettings.lead': '给为客户占卜的人用。默认关闭，一个人记日记完全用不到它。',
  'professionalSettings.enabled': '使用专业功能',
  'professionalSettings.enabledHint':
    '打开后，人物页面会出现客户资料，可以记录与客户的咨询，每位客户的同意会记录文本版本和渠道，还可以打印报告。关闭时，一个人的日记没有任何变化：没有新的页面，也没有新的必填项。再次关闭不会删除任何内容。',
  'professionalSettings.practitioner': '报告上的署名',
  'professionalSettings.practitionerHint': '印在报告顶部。留空则不印名字。最多 200 个字符。',

  'professionalSettings.disclaimers.title': '免责声明',
  'professionalSettings.disclaimers.lead':
    '报告可以附上的简短声明。文字由你来写，应用不会自己添加任何内容。生成报告时由你选择印哪几条；“默认包含在报告中”只决定一开始勾选哪几条。在这里删除一条，不会改变已经生成的报告：它们保留生成时的文字。',
  'professionalSettings.disclaimers.count': '已用 {count} / {max}',
  'professionalSettings.disclaimers.emptyTitle': '还没有免责声明',
  'professionalSettings.disclaimers.emptyBody':
    '可以自己写，也可以从三条起步文字开始再修改。没有免责声明也能生成报告。',
  'professionalSettings.disclaimers.add': '添加一条免责声明',
  'professionalSettings.disclaimers.full': '已达到 {max} 条的上限。删除一条后才能再添加。',
  'professionalSettings.disclaimers.starters': '添加三条起步文字',
  'professionalSettings.disclaimers.startersNote':
    '在下面的列表中添加三条简短文字：仅供反思与娱乐、不构成医疗、法律或财务建议、仅限成年人。点“保存”之前不会保存任何内容，每一条都可以修改或删除。这只是起步用的措辞，不是法律意见：依赖它们之前，请对照你执业所在地的规定自行审阅。',
  'professionalSettings.disclaimers.startersNoRoom': '三条起步文字需要再留出三条的空位。',
  'professionalSettings.disclaimers.startersPresent': '起步文字已经在列表中了。',
  'professionalSettings.disclaimers.startersAdded':
    '已在列表末尾添加 {count} 条起步文字。请审阅并修改，然后点“保存”。',

  'professionalSettings.row.legend': '免责声明 {n}',
  'professionalSettings.row.title': '标题',
  'professionalSettings.row.titleHint': '最多 120 个字符。',
  'professionalSettings.row.titleRequired': '请给这条免责声明起一个标题。',
  'professionalSettings.row.body': '文字',
  'professionalSettings.row.bodyHint': '最多 2000 个字符。',
  'professionalSettings.row.bodyRequired': '请写下这条免责声明的文字。',
  'professionalSettings.row.inReports': '默认包含在报告中',
  'professionalSettings.row.id': '标识：{id}',
  'professionalSettings.row.idHint': '已保存的报告通过这个标识引用免责声明，所以改标题时它不会变。',
  'professionalSettings.row.idPending': '标识会在你保存时根据标题生成，之后不再改变。',
  'professionalSettings.row.duplicate':
    '另一条免责声明已经使用了标识“{id}”。请删除这一条，换一个标题重新添加。',
  'professionalSettings.row.up': '把免责声明 {n} 上移',
  'professionalSettings.row.down': '把免责声明 {n} 下移',
  'professionalSettings.row.remove': '移除免责声明 {n}',
  'professionalSettings.row.moved': '免责声明已移到第 {n} 位，共 {count} 条。',
  'professionalSettings.row.removed': '已从列表中删除这条免责声明。点“保存”才会保留这个改动。',

  'professionalSettings.consent.title': '同意文本',
  'professionalSettings.consent.lead':
    '客户在其内容被导出给模型之前同意的文字。它按编号的版本保存，版本一旦写下就不会改变。',
  'professionalSettings.consent.open': '打开同意文本',
  'professionalSettings.key':
    '客户的联系方式以加密形式保存。保存联系方式需要服务器启动时设置 SESHATLAS_FIELD_KEY（见 docs/DEPLOY.md）；没有它就无法保存联系方式。密钥丢失后，已保存的联系方式将无法再读取，其他内容不受影响。',

  'professionalSettings.starter.reflection.title': '仅供反思与娱乐',
  'professionalSettings.starter.reflection.body':
    '本次咨询仅供反思与娱乐之用，不预测未来，其中任何说法都不是确定的。',
  'professionalSettings.starter.noAdvice.title': '不构成医疗、法律或财务建议',
  'professionalSettings.starter.noAdvice.body':
    '本次咨询及报告中的任何内容都不构成医疗、法律或财务建议。如涉及这些方面，请咨询有资质的专业人士。',
  'professionalSettings.starter.adults.title': '仅限成年人',
  'professionalSettings.starter.adults.body':
    '本次咨询仅限成年人参加。参加即表示你确认自己在所在地已成年。',

  'professionalSettings.ct.title': '同意文本',
  'professionalSettings.ct.lead':
    '客户在其内容被导出给模型之前同意的文字。每一版措辞都按编号保存为一个版本。',
  'professionalSettings.ct.back': '返回设置',
  'professionalSettings.ct.off':
    '专业功能目前是关闭的，所以暂时没有任何地方要求同意文本。你仍然可以先在这里写好。',
  'professionalSettings.ct.offLink': '打开专业功能设置',
  'professionalSettings.ct.never.title': '版本一旦写下就不会改变',
  'professionalSettings.ct.never.body':
    '保存后的版本不能编辑，也不能删除。要改措辞，就写一个新版本。客户的同意始终对应他们当时接受的那个版本：出现新版本后，其页面会显示同意文本已变化，你可以重新记录他们的同意。',
  'professionalSettings.ct.count': '{count} 个版本',
  'professionalSettings.ct.list': '同意文本的各个版本，最新的在前',
  'professionalSettings.ct.emptyTitle': '还没有同意文本',
  'professionalSettings.ct.emptyBody':
    '这是你在记录客户对“导出给模型”的同意之前，用自己的话拿给客户看的文字。它是你自己的措辞，不是法律意见；应用不会替你写。',
  'professionalSettings.ct.version': 'v{n}',
  'professionalSettings.ct.latest': '最新',
  'professionalSettings.ct.written': '写于 {date}',
  'professionalSettings.ct.hash': '哈希 {hash}',
  'professionalSettings.ct.show': 'v{n} 的文字',
  'professionalSettings.ct.fullHash': '完整哈希（文字的 SHA-256，每次记录同意时一并保存）：{hash}',
  'professionalSettings.ct.form.title': '写第 {n} 版',
  'professionalSettings.ct.form.titleLabel': '标题',
  'professionalSettings.ct.form.titleHint': '这个版本的名称。最多 200 个字符。',
  'professionalSettings.ct.form.titleRequired': '请给这个版本起一个标题。',
  'professionalSettings.ct.form.bodyLabel': '文字',
  'professionalSettings.ct.form.bodyHint':
    '用你自己的话写。最多 20000 个字符。与最新版本相同的文字不会再保存一次。',
  'professionalSettings.ct.form.bodyRequired': '请写下文字。',
  'professionalSettings.ct.form.submit': '保存为第 {n} 版',
  'professionalSettings.ct.unchanged': '这与最新版本相同。请修改文字，或继续使用那个版本。',
  'professionalSettings.ct.confirm.title': '保存为第 {n} 版？',
  'professionalSettings.ct.confirm.first':
    '这将成为第 1 版。保存后不能编辑，也不能删除。以后要改措辞，就写一个新版本。',
  'professionalSettings.ct.confirm.next':
    '这将成为第 {n} 版。保存后不能编辑，也不能删除。已有的同意仍对应他们接受的那个版本；在你重新记录之前，这些客户会显示同意文本已变化。',
  'professionalSettings.ct.confirm.save': '保存第 {n} 版',
  'professionalSettings.ct.saved': '第 {n} 版已保存。',
} satisfies Catalog<typeof en>;
