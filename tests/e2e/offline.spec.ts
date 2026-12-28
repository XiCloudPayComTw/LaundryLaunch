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
