import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { draftConfig } from '@laundrylaunch/estimate-core';
import { syntheticConfig } from '../fixtures/synthetic.ts';

const qa = (name: string): string => '[data-qa="' + name + '"]';
const managerUrl = pathToFileURL(resolve(import.meta.dirname, '../../apps/offline-manager/dist/index.html')).href;
const captureJson = async (page: Page, selector: string) => {
  const event = page.waitForEvent('download');
  await page.locator(qa(selector)).click();
  const download = await event;
  expect(download.suggestedFilename()).toMatch(/\.json$/i);
  const path = await download.path();
  if (!path) throw new Error('離線 JSON 未取得實際下載檔案');
  return JSON.parse(await readFile(path, 'utf8')) as typeof draftConfig;
};
const upload = async (page: Page, raw: string, name = 'config-test.json') => {
  await page.locator(qa('manager-import')).setInputFiles({
    name, mimeType: 'application/json', buffer: Buffer.from(raw, 'utf8'),
  });
};

test('Chromium file:// 離線視覺工作台：欄位、差異、備份及驗證後的 JSON 往返', async ({ page }) => {
  const network: string[] = [];
  page.on('request', (r) => { if (/^https?:/i.test(r.url())) network.push(r.url()); });
  await page.context().setOffline(true);
  await page.goto(managerUrl);
  await expect(page.locator(qa('offline-manager'))).toBeVisible();
  await page.locator(qa('manager-tab-equipment')).click();
  const field = page.locator(qa('manager-field-equipment[0].washKg'));
  await expect(field).toBeEditable();
  await expect(field).toHaveValue('');
  await field.fill('12');
  await expect(field).toHaveValue('12');
  await page.locator(qa('manager-tab-validation')).click();
  await expect(page.locator(qa('manager-diff'))).toContainText(/washKg|洗衣容量|12/);

  const backup = await captureJson(page, 'manager-backup');
  expect(backup.schemaVersion).toBe(1);
  expect(backup.status).toBe('draft');
  expect(backup.equipment[0]?.price).toBe(null);
  expect(backup.equipment[0]?.washKg).toBe(null);
  expect(backup.release.approved).toBe(false);
  await page.locator(qa('manager-validate')).click();
  await expect(page.locator(qa('manager-status'))).toContainText(/格式通過|驗證通過/);
  const exported = await captureJson(page, 'manager-export');
  expect(exported.equipment[0]?.id).toBe('EQ-HCT020');
  expect(exported.equipment[0]?.washKg).toBe(12);
  expect(exported.equipment[0]?.verification).toBe('pending');
  expect(exported.equipment[0]?.price).toBe(null);
  expect(exported.status).toBe('draft');
  expect(exported.release.approved).toBe(false);

  await upload(page, '{bad JSON');
  await expect(page.locator(qa('manager-errors'))).toContainText(/格式|JSON/);
  await page.locator(qa('manager-tab-equipment')).click();
  await expect(field).toHaveValue('12');
  const legacy = structuredClone(draftConfig);
  legacy.configVersion = 'draft-2026-12-28.2';
  legacy.equipment[0].id = 'EQ-001';
  legacy.equipment[0].model = 'HCG020';
  await upload(page, JSON.stringify(legacy));
  await expect(page.locator(qa('manager-errors'))).toContainText(/已退役|已退出初始目錄|舊版/);
  await page.locator(qa('manager-tab-equipment')).click();
  await expect(field).toHaveValue('12');

  const restored = structuredClone(exported);
  restored.equipment[0].washKg = 9;
  await upload(page, JSON.stringify(restored));
  await expect(page.locator(qa('manager-status'))).toContainText(/匯入成功/);
  await expect(field).toHaveValue('9');

  const testOnly = syntheticConfig();
  await upload(page, JSON.stringify(testOnly));
  await expect(page.locator(qa('manager-status'))).toContainText(/匯入成功/);
  await page.locator(qa('manager-tab-trial')).click();
  await page.locator(qa('manager-trial-qty-EQ-HCT020')).fill('1');
  await page.locator(qa('manager-trial-run')).click();
  await expect(page.locator(qa('manager-trial-result'))).toHaveAttribute('data-status', 'test');
  await expect(page.locator(qa('manager-trial-result'))).toContainText(/測試，不是正式報價/);
  expect(network).toEqual([]);
});

test('Chromium file:// localStorage 被拒時，不誤報儲存、獨立 JSON 下載仍可操作', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new DOMException('合成測試：拒絕讀取', 'SecurityError'); };
    Storage.prototype.setItem = () => { throw new DOMException('合成測試：拒絕寫入', 'SecurityError'); };
  });
  await page.goto(managerUrl);
  await expect(page.locator(qa('offline-manager'))).toBeVisible();
  await page.locator(qa('manager-save')).click();
  await expect(page.locator(qa('manager-status'))).toContainText(/無法|不支援|失敗|拒絕/);
  const file = await captureJson(page, 'manager-export');
  expect(file.status).toBe('draft');
  expect(file.equipment[0]?.id).toBe('EQ-HCT020');
  expect(file.release.approved).toBe(false);
});

// Same-version imports used to retain a prior test price in the still-mounted trial panel.
test('Chromium file:// 同版本設定匯入即時撤下舊試算；輸入、編輯、錯誤匯入、重設與基準備份', async ({ page }) => {
  await page.context().setOffline(true);
  await page.goto(managerUrl);
  const initial = syntheticConfig();
  await upload(page, JSON.stringify(initial));
  await expect(page.locator(qa('manager-status'))).toContainText('匯入成功');
  await page.locator(qa('manager-tab-trial')).click();
  const result = page.locator(qa('manager-trial-result'));
  const qty = page.locator(qa('manager-trial-qty-EQ-HCT020'));
  const area = page.locator(qa('manager-trial-area'));
  const run = async () => {
    await page.locator(qa('manager-trial-run')).click();
    await expect(result).toHaveAttribute('data-status', 'test');
    await expect(result).toContainText('測試，不是正式報價');
    const raw = (await result.innerText()).match(/NT\$\s*[\d,]+\s*至\s*[\d,]+/u)?.[0];
    expect(raw).toBeTruthy();
    return raw?.replace(/\s+/gu, ' ');
  };
  await qty.fill('1');
  const first = await run();
  expect(first).toBe('NT$ 250,000 至 400,000');
  expect(await captureJson(page, 'manager-export')).toEqual(initial);

  // Observe actual DOM commits so a passive effect cannot hide a rendered stale result
  // merely before the next Playwright auto-wait returns. No modifications to the application.
  await page.evaluate(() => {
    const capture = window as typeof window & { __qaStale?: boolean; __qaObserver?: MutationObserver };
    capture.__qaStale = false;
    capture.__qaObserver = new MutationObserver(() => {
      const announced = document.querySelector('[data-qa="manager-status"]')?.textContent?.includes('匯入成功');
      if (announced && document.querySelector('[data-qa="manager-trial-result"]')) capture.__qaStale = true;
    });
    capture.__qaObserver.observe(document.body, { childList: true, characterData: true, subtree: true });
  });
  const imported = structuredClone(initial);
  imported.equipment[0].price = { amount: 1_500_000, taxIncluded: false };
  expect(imported.configVersion).toBe(initial.configVersion);
  await upload(page, JSON.stringify(imported));
  await expect(page.locator(qa('manager-status'))).toContainText('匯入成功');
  expect(await result.count()).toBe(0);
  expect(await page.evaluate(() => {
    const capture = window as typeof window & { __qaStale?: boolean; __qaObserver?: MutationObserver };
    capture.__qaObserver?.disconnect();
    return capture.__qaStale;
  })).toBe(false);
  await qty.fill('1');
  const updated = await run();
  expect(updated).toBe('NT$ 1,600,000 至 2,000,000');
  expect(updated).not.toBe(first);
  await area.fill('50');
  expect(await result.count()).toBe(0);
  await area.fill('20');
  expect(await result.count()).toBe(0); // Reverting inputs must not resurrect an obsolete result.
  await area.fill('50');
  expect(await result.count()).toBe(0);
  const resized = await run();
  expect(resized).toBe('NT$ 1,750,000 至 2,150,000');
  expect(resized).not.toBe(updated);
  await qty.fill('2');
  expect(await result.count()).toBe(0);
  expect(await run()).toBe('NT$ 3,150,000 至 3,900,000');

  // Change a real editor field; JSON current reflects the edit and baseline remains the import.
  await page.locator(qa('manager-tab-equipment')).click();
  const price = page.locator(qa('manager-field-equipment[0].price.amount'));
  await expect(price).toHaveValue('1500000');
  await price.fill('1700000');
  const edited = structuredClone(imported);
  edited.equipment[0].price = { amount: 1_700_000, taxIncluded: false };
  expect(await captureJson(page, 'manager-backup')).toEqual(imported);
  expect(await captureJson(page, 'manager-export')).toEqual(edited);
  await page.locator(qa('manager-tab-trial')).click();
  expect(await result.count()).toBe(0);
  await qty.fill('1');
  const editedRange = await run();
  expect(editedRange).toBe('NT$ 1,800,000 至 2,250,000');
  expect(editedRange).not.toBe(updated);

  // Invalid same-version import cannot change the effective edited settings or baseline.
  const broken = structuredClone(edited);
  broken.equipment[0].price = { amount: -1, taxIncluded: false };
  await upload(page, JSON.stringify(broken));
  await expect(page.locator(qa('manager-errors'))).toBeVisible();
  expect(await captureJson(page, 'manager-export')).toEqual(edited);
  expect(await captureJson(page, 'manager-backup')).toEqual(imported);
  await page.locator(qa('manager-tab-trial')).click();
  expect(await result.count()).toBe(0);
  await qty.fill('1');
  expect(await run()).toBe(editedRange);

  await page.locator(qa('manager-reset')).click();
  await expect(page.locator(qa('manager-reset'))).toContainText('確定重設');
  await page.locator(qa('manager-reset')).click();
  expect(await result.count()).toBe(0);
  expect(await captureJson(page, 'manager-export')).toEqual(draftConfig);
  expect(await captureJson(page, 'manager-backup')).toEqual(draftConfig);
  await page.locator(qa('manager-tab-trial')).click();
  expect(await result.count()).toBe(0);
  await qty.fill('1');
  await page.locator(qa('manager-trial-run')).click();
  await expect(result).toHaveAttribute('data-status','pending');
  await expect(result).not.toContainText(/NT\$\s*[\d,]+/u);
});

test('Chromium file:// 十一計價模組缺口：金額 0／未稅不是缺值，仍未核准發布', async ({ page }) => {
  await page.context().setOffline(true);
  await page.goto(managerUrl);
  await page.locator(qa('manager-tab-validation')).click();
  const readiness = page.locator(qa('manager-readiness'));
  await expect(readiness).toBeVisible();
  await expect(readiness.locator(qa('manager-readiness-count'))).toContainText(/／11/);
  const equipment = readiness.locator(qa('manager-readiness-equipment'));
  await equipment.locator('summary').click();
  const machine = equipment.getByRole('listitem').filter({ has: page.getByText('HCT020', { exact: true }) });
  await expect(machine).toContainText('設備估價單價（NT$／台）');
  await expect(machine).toContainText('含稅／未稅口徑');
  await expect(machine).toContainText('實機規格核對');
  await equipment.locator(qa('manager-readiness-open-equipment')).click();
  await expect(page.getByText('每台實體機組的估價端單價。', { exact: false }).first()).toBeVisible();
  await page.locator(qa('manager-add-equipment[0].price')).click();
  await page.locator(qa('manager-field-equipment[0].price.amount')).fill('0');
  await page.locator(qa('manager-field-equipment[0].price.taxIncluded')).selectOption('false');
  const exported = await captureJson(page, 'manager-export');
  expect(exported.equipment[0]?.price).toEqual({ amount: 0, taxIncluded: false });
  expect(exported.equipment[0]?.verification).toBe('pending');
  expect(exported.status).toBe('draft');
  expect(exported.release.approved).toBe(false);

  await page.locator(qa('manager-tab-validation')).click();
  await equipment.locator('summary').click();
  await expect(machine).not.toContainText('設備估價單價（NT$／台）');
  await expect(machine).not.toContainText('含稅／未稅口徑');
  await expect(machine).toContainText('實機規格核對');
  await expect(readiness.getByText('發布與案例校正（另行核准）', { exact: true })).toBeVisible();
});
