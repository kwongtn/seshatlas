// The personal annotation layer (ADR-0043), in a Chinese interface: rename a card without touching the
// pack, see the new name in the card page and a reading, flag it for review, find it in the review list,
// then remove the wording and bring it back with Undo.
import { expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';

const CARD = '/cards/rws-1909%2Fmajor-00';

test('rename, flag, review list, remove and undo', async ({ page, diary }) => {
  await diary.updateSettings({ ui_locale: 'zh-CN' });
  const h1 = page.getByRole('heading', { level: 1 });
  const toggle = page.getByRole('button', { name: '修改用词、添加笔记或标记待复核' });
  const wording = page.getByRole('textbox', { name: '你的用词', exact: true });
  const save = page.getByRole('button', { name: '保存', exact: true });
  const openPanel = async (title: string) => {
    await openApp(page, CARD);
    await expect(h1).toHaveText(title);
    await toggle.click();
    await expect(wording).toBeVisible();
  };

  // Rename it in Chinese: the page title follows.
  await openPanel('愚者');
  await expect(page.getByText('牌包原文：愚者')).toBeVisible();
  await wording.fill('傻瓜');
  await save.click();
  await expect(h1).toHaveText('傻瓜');

  // A reading that contains the card shows the new name too.
  const { reading } = await diary.createReading(
    readingBody({
      placements: [
        { role: 'position', position_key: 'card', card_ref: 'rws-1909/major-00', sequence: 1 },
      ],
    }),
  );
  await openApp(page, `/readings/${reading.id}`);
  await expect(page.getByRole('main')).toContainText('傻瓜');

  // Flag it with a review note: a badge beside the title.
  await openPanel('傻瓜');
  await expect(wording).toHaveValue('傻瓜');
  await page.getByRole('combobox', { name: '复核', exact: true }).selectOption('needs_review');
  await page.getByRole('textbox', { name: '复核备注' }).fill('再想想');
  await save.click();
  await expect(page.locator('header').getByText('待复核')).toBeVisible();

  // The review list: the pack's own name, the person's wording and note; both filters keep it.
  await openApp(page, '/library/review');
  const row = page.getByRole('listitem').filter({ hasText: '再想想' });
  await expect(row.getByRole('link', { name: '愚者' })).toBeVisible();
  await expect(row).toContainText('你的用词：傻瓜');
  await page.getByRole('combobox', { name: '牌包' }).selectOption('rws-1909');
  await page.getByRole('combobox', { name: '语言' }).selectOption('zh-CN');
  await expect(row).toBeVisible();
  await expect(page.getByText('1 项')).toBeVisible();

  // Remove it: the pack's wording is back; Undo restores the person's.
  await openPanel('傻瓜');
  await page.getByRole('button', { name: '删除我的用词和笔记' }).click();
  await expect(h1).toHaveText('愚者');
  await page.getByRole('button', { name: '撤销' }).click();
  await expect(h1).toHaveText('傻瓜');
});
