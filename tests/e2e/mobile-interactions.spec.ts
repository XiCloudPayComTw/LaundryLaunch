import { expect, test, type Locator, type Page } from '@playwright/test';
import { STORAGE_KEY } from '../../apps/public-estimator/src/features/estimate/draft.ts';

const qa = (name: string) => '[data-qa="' + name + '"]';
const step = (page: Page, name: string) => page.locator('main[data-step="' + name + '"]');
const control = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true, includeHidden: true });
const popup = (page: Page, name: string) => page.getByRole('listbox', { name: new RegExp('^(選擇)?' + name + '$', 'u') });
const option = (page: Page, label: string, name: string) => popup(page, label).getByRole('option', { name, exact: true });
const activeText = async (owner: Locator) => owner.evaluate((el) => {
  const id = el.getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.textContent?.trim() : undefined;
});
const ring = async (target: Locator) => target.evaluate((el) => {
  const styles = getComputedStyle(el);
  return (styles.outlineStyle !== 'none' && parseFloat(styles.outlineWidth) > 0) || styles.boxShadow !== 'none';
});
const ready = async (page: Page, name: string) => {
  await expect(step(page, name)).toBeVisible();
  await page.clock.runFor(420);
};
const tapNav = async (page: Page) => {
  await page.clock.install();
  await page.goto('./');
  await page.locator(qa('start-estimate')).tap();
  await ready(page, 'county');
};
const tapChoice = async (page: Page, label: string, name: string, next: string) => {
  await control(page, label).tap();
  await option(page, label, name).tap();
  await ready(page, next);
};
const noOverflow = async (page: Page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth) + 1);
};

test.describe('觸控／窄視窗輸入（瀏覽器裝置模擬）', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('@mobile-core 初始／觸控切題保留讀屏焦點但不出現輪廓；選擇後僅前進一題及保存', async ({ page }) => {
    await page.clock.install();
    await page.goto('./');
    const main = page.locator('main#main-content');
    await expect(main).toBeVisible();
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    expect(await ring(main)).toBe(false);
    await page.evaluate(() => {
      const capture = window as Window & { __qaTouchStart?: boolean };
      document.addEventListener('touchstart', () => { capture.__qaTouchStart = true; }, { once: true, capture: true });
    });
    await page.locator(qa('start-estimate')).tap();
    await ready(page, 'county');
    expect(await page.evaluate(() => (window as Window & { __qaTouchStart?: boolean }).__qaTouchStart)).toBe(true);
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeFocused();
    expect(await ring(heading)).toBe(false);
    await control(page, '縣市').tap();
    await expect(control(page, '縣市')).toHaveAttribute('aria-expanded', 'true');
    const sheet = page.getByRole('dialog', { name: '選擇縣市', exact: true });
    await expect(sheet).toHaveAttribute('aria-modal', 'true');
    await expect(sheet.getByRole('listbox', { name: '選擇縣市', exact: true })).toBeFocused();
    await noOverflow(page);
    // Test re-entrant selection on the actual DOM point, not mocked input/state.
    await option(page, '縣市', '臺中市').evaluate((el) => {
      const item = el as HTMLElement;
      item.click();
      item.click();
    });
    await ready(page, 'district');
    await expect(heading).toBeFocused();
    expect(await ring(heading)).toBe(false);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), STORAGE_KEY);
    expect(saved.step).toBe('district');
    expect(saved.answers?.county).toBe('臺中市');
    expect(saved.answers?.district).toBeUndefined();
    // Same physical tap flow advances district, and history still knows last selected value.
    await tapChoice(page, '鄉鎮市區', '西屯區', 'area');
    await page.locator(qa('wizard-back')).tap();
    await ready(page, 'district');
    await expect(control(page, '鄉鎮市區')).toContainText('西屯區');
    expect(await ring(heading)).toBe(false);
    await page.reload();
    await expect(step(page, 'resume')).toBeVisible();
    await page.locator(qa('resume-draft')).tap();
    await ready(page, 'district');
    await expect(control(page, '鄉鎮市區')).toContainText('西屯區');
  });

  test('@mobile-core 行動白色選單長列表、End/Home、Esc／點擊外部回復及背景鎖定', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 620 });
    await tapNav(page);
    await tapChoice(page, '縣市', '臺中市', 'district');
    await tapChoice(page, '鄉鎮市區', '西屯區', 'area');
    const trigger = control(page, '實際可使用坪數');
    const list = popup(page, '實際可使用坪數');
    await trigger.tap();
    const dialog = page.getByRole('dialog', { name: '選擇實際可使用坪數', exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(list).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: '關閉選單', exact: true })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(list).toBeFocused();
    await expect(list.getByRole('option')).toHaveCount(82);
    await expect(list.getByRole('option', { name: '20 坪', exact: true })).toHaveCount(1);
    await expect(list.getByRole('option', { name: '100 坪', exact: true })).toHaveCount(1);
    // Verify that a real scroll region exists and body/root cannot scroll behind the modal.
    expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight + 10)).toBe(true);
    const lock = await page.evaluate(() => [document.body, document.documentElement].some((el) => {
      const style = getComputedStyle(el);
      return ['hidden', 'clip'].includes(style.overflowY) || style.position === 'fixed';
    }));
    expect(lock).toBe(true);
    await page.keyboard.press('End');
    await expect.poll(() => activeText(list)).toMatch(/20–100.*人工諮詢/);
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await page.keyboard.press('Home');
    await expect.poll(() => activeText(list)).toBe('20 坪');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(await page.evaluate(() => [document.body, document.documentElement].every((el) => {
      const style = getComputedStyle(el);
      return !['hidden', 'clip'].includes(style.overflowY) && style.position !== 'fixed';
    }))).toBe(true);
    await trigger.tap();
    await expect(dialog).toBeVisible();
    // Overlay is viewport-full; tap a true exterior point above the bottom-sheet surface.
    const firstOption = await list.getByRole('option').first().boundingBox();
    expect(firstOption?.y ?? 0).toBeGreaterThan(24);
    await page.touchscreen.tap(4, 4);
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(step(page, 'area')).toBeVisible();
    await noOverflow(page);
  });
});

test('桌面初始／滑鼠導航無青框，鍵盤 skip link、組合框焦點、Arrow／Home／End／Escape／外點正常', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.clock.install();
  await page.goto('./');
  const main = page.locator('main#main-content');
  await expect(main).toBeVisible();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(await ring(main)).toBe(false);
  const skipLink = page.getByRole('button', { name: '跳至主要內容', exact: true });
  // The first Tab from a fresh page must reach the skip control, not jump past the header.
  await page.keyboard.press('Tab');
  await expect(skipLink).toBeFocused();
  expect(await ring(skipLink)).toBe(true);
  await page.keyboard.press('Enter');
  await expect(main).toBeFocused();
  const start = page.locator(qa('start-estimate'));
  for (let i = 0; i < 8 && !await start.evaluate((el) => el === document.activeElement); i++) await page.keyboard.press('Tab');
  await expect(start).toBeFocused();
  expect(await ring(start)).toBe(true);
  await page.keyboard.press('Enter');
  await ready(page, 'county');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeFocused();
  expect(await ring(heading)).toBe(true);
  const trigger = control(page, '縣市');
  for (let i = 0; i < 8 && !await trigger.evaluate((el) => el === document.activeElement); i++) await page.keyboard.press('Tab');
  await expect(trigger).toBeFocused();
  expect(await ring(trigger)).toBe(true);
  await page.keyboard.press('ArrowDown');
  const list = popup(page, '縣市');
  await expect(list).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(trigger).toBeFocused();
  const opts = list.getByRole('option');
  const first = (await opts.first().textContent())?.trim();
  const second = (await opts.nth(1).textContent())?.trim();
  const last = (await opts.last().textContent())?.trim();
  await page.keyboard.press('Home');
  await expect.poll(() => activeText(trigger)).toBe(first);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => activeText(trigger)).toBe(second);
  await page.keyboard.press('End');
  await expect.poll(() => activeText(trigger)).toBe(last);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => activeText(trigger)).not.toBe(last);
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.click();
  await expect(list).toBeVisible();
  await step(page, 'county').getByText(/適用一樓店面/).click();
  await expect(list).toHaveCount(0);
  await expect(step(page, 'county')).toBeVisible();
  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await ready(page, 'district');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  expect(await ring(page.getByRole('heading', { level: 1 }))).toBe(true);
});

test('@mobile-core 真實開場 CSS 動畫達透明度 0 才卸載，未提前切換', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const capture = window as Window & { __qaIntroEnd?: { opacity: number; connected: boolean; elapsed: number } };
    document.addEventListener('animationend', (event) => {
      const el = event.target as Element | null;
      if (el?.matches('[data-qa="intro-identity"]')) {
        capture.__qaIntroEnd = { opacity: Number(getComputedStyle(el).opacity), connected: el.isConnected, elapsed: event.elapsedTime };
      }
    }, true);
  });
  await page.goto('./');
  const intro = page.locator(qa('intro-screen'));
  await expect(intro).toBeVisible();
  await expect(page.locator(qa('start-estimate'))).toHaveCount(0);
  await expect(page.locator(qa('start-estimate'))).toBeVisible({ timeout: 6_000 });
  await expect(intro).toHaveCount(0);
  const end = await page.evaluate(() => (window as Window & { __qaIntroEnd?: { opacity: number; connected: boolean; elapsed: number } }).__qaIntroEnd);
  expect(end?.connected).toBe(true);
  expect(end?.elapsed ?? 0).toBeGreaterThan(0.5);
  expect(end?.opacity).toBeLessThanOrEqual(0.01);
});

test('開場沒有動畫結束通知也會完成零透明狀態；可由背景時間差復原', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const capture = window as Window & { __qaHidden?: boolean; __qaSettledOpacity?: number; };
    capture.__qaHidden = true;
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => capture.__qaHidden ? 'hidden' : 'visible' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => capture.__qaHidden });
    document.addEventListener('animationend', (event) => {
      const el = event.target as Element | null;
      if (el?.matches('[data-qa="intro-identity"]')) {
        event.stopImmediatePropagation();
      }
    }, true);
    new MutationObserver((changes) => {
      for (const change of changes) {
        if (change.type === 'attributes' && change.target instanceof Element &&
            change.target.matches('[data-qa="intro-identity"][data-intro-phase="settled"]') && change.target.isConnected)
          capture.__qaSettledOpacity = Number(getComputedStyle(change.target).opacity);
      }
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-intro-phase'] });
  });
  await page.clock.install();
  await page.goto('./');
  await expect(page.locator(qa('intro-screen'))).toBeVisible();
  // Synthetic visibility event is a lifecycle regression; not an OS background/LINE reproduction.
  await page.clock.fastForward(3_500);
  await page.evaluate(() => {
    const capture = window as Window & { __qaHidden?: boolean };
    capture.__qaHidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(500);
  await expect(page.locator(qa('start-estimate'))).toBeVisible();
  await expect(page.locator(qa('intro-screen'))).toHaveCount(0);
  const opacity = await page.evaluate(() => (window as Window & { __qaSettledOpacity?: number }).__qaSettledOpacity);
  expect(opacity).toBeLessThanOrEqual(0.01);
});
