import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { draftConfig } from '@laundrylaunch/estimate-core';
import { INTRO_KEY, STORAGE_KEY, serializeDraft } from '../../apps/public-estimator/src/features/estimate/draft.ts';
import { syntheticConfig, syntheticInput } from '../fixtures/synthetic.ts';

const qa = (name: string): string => '[data-qa="' + name + '"]';
const step = (page: Page, name: string) => page.locator('main[data-step="' + name + '"]');
const PREVIEW_LABEL = '非正式驗收版｜非正式報價／價格待確認';
const previewNotice = async (page: Page) => {
  const notice = page.locator(qa('preview-notice'));
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText(PREVIEW_LABEL);
};
const ready = async (page: Page, name: string) => {
  await expect(step(page, name)).toBeVisible();
  await previewNotice(page);
  // The app's anti-double-click guard and its transition are deliberately left intact.
  // A deterministic in-browser clock advances it between actual interactions.
  await page.clock.runFor(420);
};
const pick = async (page: Page, label: RegExp, next: string) => {
  await page.locator('main[data-step]').getByRole('button', { name: label }).click();
  await ready(page, next);
};
const start = async (page: Page) => {
  await page.clock.install();
  await page.goto('./');
  await expect(page.locator(qa('intro-skip'))).toHaveCount(0);
  await previewNotice(page);
  await page.locator(qa('start-estimate')).click();
  await ready(page, 'county');
};
const combobox = (page: Page, label: string) => page.getByRole('combobox', { name: label, exact: true, includeHidden: true });
const openOptions = async (page: Page, label: string) => {
  const control = combobox(page, label);
  if (await control.getAttribute('aria-expanded') !== 'true') await control.click();
  await expect(control).toHaveAttribute('aria-expanded', 'true');
  const list = page.getByRole('listbox', { name: new RegExp('^(選擇)?' + label + '$', 'u') });
  await expect(list).toBeVisible();
  return list;
};
const selectChoice = async (page: Page, label: string, choice: string) => {
  await (await openOptions(page, label)).getByRole('option', { name: choice, exact: true }).click();
};
const chooseLocation = async (page: Page) => {
  await selectChoice(page, '縣市', '臺中市');
  await ready(page, 'district');
  await selectChoice(page, '鄉鎮市區', '西屯區');
  await ready(page, 'area');
};
const noOverflow = async (page: Page) => {
  const sizes = await page.evaluate(() => ({
    root: document.documentElement.scrollWidth,
    view: document.documentElement.clientWidth,
  }));
  expect(sizes.root).toBeLessThanOrEqual(sizes.view + 1);
};

for (const width of [320, 375, 390, 430, 1280]) {
  test(`${width} px 真實 DOM：完整手選、鍵盤、返回保留、重整、pending、PNG`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
    // Record text actually passed to the real canvas glyph renderer, not merely the surrounding UI.
    await page.addInitScript(() => {
      const capture = window as Window & { __qaDrawn?: string[] };
      capture.__qaDrawn = [];
      const fill = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
        capture.__qaDrawn?.push(text);
        return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
      };
    });
    await start(page);
    await expect(step(page, 'county')).toContainText(/一樓/);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('outline-style', 'none');
    await noOverflow(page);
    await chooseLocation(page);
    const area = combobox(page, '實際可使用坪數');
    const areaList = await openOptions(page, '實際可使用坪數');
    await expect(areaList.getByRole('option', { name: '20 坪', exact: true })).toHaveText('20 坪');
    await expect(areaList.getByRole('option', { name: '100 坪', exact: true })).toHaveText('100 坪');
    if (width === 320) {
      await selectChoice(page, '實際可使用坪數', '不在 20–100 坪範圍內／需人工諮詢');
      await expect(step(page, 'area')).toContainText(/超出適用範圍/);
      await expect((await openOptions(page, '實際可使用坪數')).getByRole('option', {
        name: '不在 20–100 坪範圍內／需人工諮詢', exact: true,
      })).toHaveAttribute('aria-selected', 'true');
    }
    await selectChoice(page, '實際可使用坪數', '32 坪');
    await ready(page, 'shape');
    await page.locator(qa('wizard-back')).click();
    await ready(page, 'area');
    await expect(area).toContainText('32 坪');
    await pick(page, /^沿用 32 坪$/, 'shape');
    if (width === 1280) {
      const shape = page.getByRole('button', { name: /^略長方形/ });
      await shape.focus();
      await page.keyboard.press('Enter');
      await ready(page, 'gas');
    } else {
      await pick(page, /^略長方形/, 'gas');
    }
    await pick(page, /^桶裝瓦斯/, 'tower');
    await pick(page, /^室內維修區/, 'mode');
    await pick(page, /^自行選擇設備/, 'equipment');
    await expect(page.getByRole('button', { name: '確認設備數量', exact: true })).toBeDisabled();
    await expect(step(page, 'equipment')).not.toContainText(/HCG020|HST030/);
    const plus = page.getByRole('button', { name: '增加 HCT020', exact: true });
    if (width < 500) {
      const hit = await plus.boundingBox();
      expect(hit?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(hit?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await plus.click();
    await page.getByRole('button', { name: '增加 HSG030', exact: true }).click();
    if (width === 1280) {
      // Cover the variable-height export and the last equipment row, with all eight candidate models.
      for (const model of ['HCT030', 'HCT040', 'HSG050', 'HTT30', 'WD6-11', 'WD6-18']) {
        await page.getByRole('button', { name: '增加 ' + model, exact: true }).click();
      }
    }
    await expect(page.locator('[data-preflight="pending"]')).toBeVisible();
    await noOverflow(page);
    await page.reload();
    await expect(step(page, 'resume')).toBeVisible();
    await previewNotice(page);
    await page.locator(qa('resume-draft')).click();
    await ready(page, 'equipment');
    await expect(page.getByLabel('HCT020 已選 1 台', { exact: true })).toBeVisible();
    await expect(page.getByLabel('HSG030 已選 1 台', { exact: true })).toBeVisible();
    await pick(page, /^僅保留非正式需求$/, 'decoration');
    await pick(page, /^A｜潔白簡約/, 'confirm');
    await pick(page, /^檢視規劃結果$/, 'result');
    await expect(page.locator(qa('result-status'))).toHaveAttribute('data-status', 'pending');
    await expect(page.locator(qa('result-status'))).toContainText('價格待確認');
    await expect(step(page, 'result')).not.toContainText(/NT\$\s*[\d,]+/);
    await noOverflow(page);
    if (width === 390) {
      // Real responsive reflow on the same loaded result, not five isolated mock DOMs.
      await page.setViewportSize({ width: 844, height: 390 });
      await previewNotice(page);
      await noOverflow(page);
      await expect(page.locator(qa('result-status'))).toHaveAttribute('data-status', 'pending');
      await page.setViewportSize({ width, height: 844 });
      await noOverflow(page);
      await previewNotice(page);
    }

    const event = page.waitForEvent('download');
    await page.locator(qa('download-png')).click();
    const download = await event;
    expect(download.suggestedFilename()).toMatch(/\.png$/i);
    const path = await download.path();
    expect(path).toBeTruthy();
    if (!path) throw new Error('下載 PNG 未取得檔案');
    const bytes = await readFile(path);
    expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(bytes.subarray(12, 16).toString('ascii')).toBe('IHDR');
    expect(bytes.readUInt32BE(16)).toBe(1080);
    expect(bytes.readUInt32BE(20)).toBeGreaterThanOrEqual(1920);
    if (width === 1280) expect(bytes.readUInt32BE(20)).toBeGreaterThan(1920);
    expect(bytes.length).toBeGreaterThan(4096);
    const labels = await page.evaluate(() => (window as Window & { __qaDrawn?: string[] }).__qaDrawn ?? []);
    const printed = labels.join('');
    expect(printed).toContain(PREVIEW_LABEL);
    expect(printed).toContain('非正式需求摘要');
    expect(printed).toContain('價格待確認');
    expect(printed).toContain('HCT020');
    expect(printed).toContain('HSG030');
    if (width === 1280) {
      expect(printed).toContain('WD6-18');
      expect(printed).toContain('本機產生');
      const distinguishable = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 68;
        const context = canvas.getContext('2d');
        if (!context) return false;
        const pixels = (glyph: string) => {
          context.clearRect(0, 0, 68, 68);
          context.font = "'Noto Sans TC', system-ui, sans-serif".replace(/^/, '42px ');
          context.textBaseline = 'top';
          context.fillText(glyph, 0, 0);
          return Array.from(context.getImageData(0, 0, 68, 68).data);
        };
        const wash = pixels('洗');
        const dry = pixels('烘');
        return wash.some((value, index) => value !== dry[index]);
      });
      expect(distinguishable).toBe(true);
    }
    expect(printed).not.toMatch(/NT\$\s*[\d,]+|LAUNDRYLAUNCH_SYNTHETIC_TEST_ONLY/);
  });
}

test('動畫、快速切題及推薦模式不沿用手選；自然瓦斯接管題保留', async ({ page }) => {
  await start(page);
  await chooseLocation(page);
  await selectChoice(page, '實際可使用坪數', '20 坪');
  await ready(page, 'shape');
  // 同一事件循環重送兩次，仍只前進一題且不覆寫已選形狀。
  await page.getByRole('button', { name: /^接近方形/ }).evaluate((el) => {
    (el as HTMLButtonElement).click();
    (el as HTMLButtonElement).click();
  });
  await ready(page, 'gas');
  await pick(page, /^天然氣/, 'connection');
  await pick(page, /^已接管$/, 'tower');
  await pick(page, /^屋頂/, 'mode');
  await pick(page, /^自行選擇設備/, 'equipment');
  await page.getByRole('button', { name: '增加 HCT040', exact: true }).click();
  await page.locator(qa('wizard-back')).click();
  await ready(page, 'mode');
  await pick(page, /^智慧推薦一組/, 'equipment');
  await expect(step(page, 'equipment')).toContainText(/資料待確認|尚未核實/);
  await pick(page, /^僅保留非正式需求$/, 'decoration');
  await pick(page, /^B｜摩登質感/, 'confirm');
  await pick(page, /^檢視規劃結果$/, 'result');
  await expect(step(page, 'result')).not.toContainText('HCT040');
  await expect(page.locator(qa('result-status'))).toHaveAttribute('data-status', 'pending');
});

test('舊型號草稿重新選擇，保留 HTT30 與地區／坪數；不可從舊 result 繞過', async ({ page }) => {
  const old = { ...syntheticInput(), equipment: [{ id: 'EQ-001', quantity: 2 }, { id: 'EQ-006', quantity: 1 }] };
  const raw = serializeDraft('result', old, 'draft-2026-12-28.2');
  await page.addInitScript(([key, payload]) => {
    if (!sessionStorage.getItem('qa.seeded-old-draft')) {
      localStorage.setItem(key, payload);
      sessionStorage.setItem('qa.seeded-old-draft', '1');
    }
  }, [STORAGE_KEY, raw] as const);
  await page.clock.install();
  await page.goto('./#/estimate');
  await expect(step(page, 'resume')).toBeVisible();
  await page.locator(qa('resume-draft')).click();
  await ready(page, 'equipment');
  await expect(page.locator(qa('catalog-migration'))).toBeVisible();
  await expect(page.getByLabel('HTT30 已選 1 台', { exact: true })).toBeVisible();
  await expect(page.getByLabel('HCT020 已選 0 台', { exact: true })).toBeVisible();
  await expect(page.locator(qa('result-status'))).toHaveCount(0);
  const persisted = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), STORAGE_KEY);
  expect(persisted.answers?.county).toBe(old.county);
  expect(persisted.answers?.district).toBe(old.district);
  expect(persisted.answers?.areaPing).toBe(old.areaPing);
  expect(persisted.answers?.equipment).toEqual([{ id: 'EQ-006', quantity: 1 }]);
  await page.reload();
  await expect(step(page, 'resume').locator(qa('catalog-migration'))).toBeVisible();
  await page.locator(qa('resume-draft')).click();
  await ready(page, 'equipment');
  await expect(page.locator(qa('catalog-migration'))).toBeVisible();
  await page.getByRole('button', { name: '增加 HCT020', exact: true }).click();
  await pick(page, /^僅保留非正式需求$/, 'decoration');
  await expect(page.locator(qa('catalog-migration'))).toHaveCount(0);
});

test('Intro 真實動畫開場可略過、頁面重整後不重播；偏好減少動態時不播放', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto('./');
  await expect(page.locator(qa('intro-skip'))).toBeVisible();
  await expect(page.locator(qa('intro-skip'))).not.toBeFocused();
  await previewNotice(page);
  await page.keyboard.press('Tab');
  await expect(page.locator(qa('intro-skip'))).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator(qa('start-estimate'))).toBeVisible();
  await page.reload();
  await expect(page.locator(qa('intro-skip'))).toHaveCount(0);
  expect(await page.evaluate((key) => sessionStorage.getItem(key), INTRO_KEY)).toBe('1');
  await page.evaluate((key) => sessionStorage.removeItem(key), INTRO_KEY);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
  await expect(page.locator(qa('intro-skip'))).toHaveCount(0);
  await expect(page.locator(qa('start-estimate'))).toBeVisible();
  await previewNotice(page);
  await page.getByRole('link', {name: '前往了解', exact:true}).click();
  await expect(page).toHaveURL(/#\/explore$/u);
  await previewNotice(page);
  await noOverflow(page);
});

test('隔離合成設定的真實 DOM：已知空間過量從舊結果回到設備，無法送出', async ({ page }) => {
  // Only in the test process on loopback. No repo production config or preview build is modified.
  const synthetic = syntheticConfig();
  const washer = synthetic.equipment.find(({ id }) => id === 'EQ-HCT020');
  if (!washer?.dimensions) throw new Error('缺少合成幾何資料');
  washer.dimensions.depthMm = 12_000;
  synthetic.pricing.taxRate = null; // Lack of price cannot conceal an independently known-invalid layout.
  const server = await createServer({
    configFile: false,
    root: resolve(import.meta.dirname, '../../apps/public-estimator'),
    base: '/LaundryLaunch/',
    publicDir: false,
    plugins: [react()],
    define: { __LAUNDRYLAUNCH_RELEASE__: JSON.stringify(synthetic) },
    server: { host: '127.0.0.1', port: 0, strictPort: true, hmr: false },
  });
  try {
    await server.listen();
    const address = server.httpServer?.address();
    if (!address || typeof address === 'string') throw new Error('隔離 Vite 預覽未取得連線埠');
    const input = {
      ...syntheticInput(), areaPing: 20, shape: '1:3' as const,
      equipment: [{ id: washer.id, quantity: 2 }],
    };
    const raw = serializeDraft('result', input, draftConfig.configVersion);
    await page.addInitScript(([key, payload]) => localStorage.setItem(key, payload), [STORAGE_KEY, raw] as const);
    await page.clock.install();
    await page.goto('http://127.0.0.1:' + address.port + '/LaundryLaunch/#/estimate');
    await page.locator(qa('resume-draft')).click();
    await ready(page, 'equipment');
    await expect(page.locator('[data-preflight="invalid"]')).toBeVisible();
    await expect(page.getByRole('button', { name: '確認設備數量', exact: true })).toBeDisabled();
    await expect(page.locator(qa('result-status'))).toHaveCount(0);
    await expect(page.getByRole('button', { name: '修改坪數', exact: true })).toBeEnabled();
    await noOverflow(page);
  } finally {
    await server.close();
  }
});
