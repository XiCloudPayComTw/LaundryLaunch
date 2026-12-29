import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { draftConfig, evaluateEstimate, isProductionReady, type EstimateConfig, type EstimateResult } from '@laundrylaunch/estimate-core';
import { estimatePngModel, PNG_MIN_HEIGHT, PNG_WIDTH, wrapPngText } from '../apps/public-estimator/src/features/estimate/estimate-png.ts';
import { syntheticConfig, syntheticInput } from './fixtures/synthetic.ts';

const timestamp = new Date('2026-12-27T17:05:00Z');
const plausibleReady: EstimateResult = {
  status: 'ready', range: { min: 950_000, max: 1_250_000 }, reasons: [], warnings: [], counts: null, space: null,
};

const productionShape = (): EstimateConfig => {
  // Pure internal fixture for checking the gate. No files, images, real costs or brand.
  const c = syntheticConfig();
  c.status = 'production';
  c.release = { approved: true, calibrated: true };
  c.brand = { approved: true, name: '純合成品牌（測試）', logo: 'assets/synthetic-test-only.png' };
  c.contact = { approved: true, lineUrl: 'https://lin.ee/sample-test-only', telephone: '00000000' };
  c.equipment = c.equipment.map((item) => ({
    ...item, verification: 'verified', photo: 'assets/synthetic-test-only.png', photoVerified: true,
  }));
  return c;
};

describe('PNG 內容與尺寸純邏輯（非 DOM）', () => {
  test('草稿即使收到偽 ready 和核准樣式也不匯出金額、品牌或聯繫；台北日期與範圍存在', () => {
    const input = syntheticInput();
    const altered = structuredClone(draftConfig);
    altered.brand = { approved: true, name: '不應曝光', logo: 'assets/template.png' };
    altered.contact = { approved: true, lineUrl: 'https://lin.ee/no-public-contact', telephone: '00000000' };
    const image = estimatePngModel(input, altered.equipment, input.equipment, plausibleReady, altered, timestamp);
    assert.equal(image.status, 'draft');
    assert.equal(image.title, '非正式需求摘要');
    assert.equal(image.previewLabel, '非正式驗收版｜非正式報價／價格待確認');
    assert.equal(image.amount, null);
    assert.equal(image.brand, null);
    assert.equal(image.logo, null);
    assert.deepEqual(image.contact, []);
    assert.equal(image.date, '2026/12/28');
    const output = JSON.stringify(image);
    for (const marker of ['HCT020', '31 坪', '價格待確認', '使用提醒', '預計包含', '不包含', '現勘']) assert.ok(output.includes(marker));
    assert.doesNotMatch(output, /950,000|1,250,000|不應曝光|no-public-contact/i);
    assert.equal(PNG_WIDTH, 1080);
    assert.equal(PNG_MIN_HEIGHT, 1920);
  });

  test('合成 test 真有 range 仍不匯出；production 假標記和非 ready 結果均不能出價', () => {
    const site = syntheticInput();
    const testConfig = syntheticConfig();
    const estimate = evaluateEstimate(site, testConfig);
    assert.equal(estimate.status, 'test');
    assert.ok(estimate.range);
    const testImage = estimatePngModel(site, draftConfig.equipment, site.equipment, estimate, testConfig, timestamp);
    assert.equal(testImage.amount, null);
    assert.equal(testImage.previewLabel, '非正式驗收版｜非正式報價／價格待確認');
    const invalid = { ...draftConfig, status: 'production' } as const;
    assert.equal(estimatePngModel(site, invalid.equipment, site.equipment, plausibleReady, invalid, timestamp).amount, null);
    const template = productionShape();
    assert.equal(isProductionReady(template).ok, true);
    const approved = estimatePngModel(site, template.equipment, site.equipment, plausibleReady, template, timestamp);
    assert.equal(approved.status, 'estimate');
    assert.equal(approved.previewLabel, null);
    assert.match(approved.amount ?? '', /950,000.*1,250,000/);
    assert.equal(approved.brand, template.brand.name);
    assert.equal(approved.logo, template.brand.logo);
    assert.equal(approved.contact.length, 2);
    for (const result of [estimate, { ...plausibleReady, status: 'pending' as const }, {
      ...plausibleReady, range: { min: -100, max: 200 },
    }]) {
      assert.equal(estimatePngModel(site, template.equipment, site.equipment, result, template, timestamp).amount, null);
    }
    template.contact.approved = false;
    assert.equal(isProductionReady(template).ok, false);
    assert.deepEqual(estimatePngModel(site, template.equipment, site.equipment, plausibleReady, template, timestamp).contact, []);
  });

  test('中文與長連續型號依量測寬度分行，保留所有字元及組合 emoji', () => {
    const segmenter = new Intl.Segmenter('zh-TW', { granularity: 'grapheme' });
    const measure = (line: string) => [...segmenter.segment(line)].length;
    const paragraph = '洗衣清單，商用型號' + 'ABCD1234567890'.repeat(10) + '👩🏾‍🔧報價待確認。';
    const wrapped = wrapPngText(paragraph, 10, measure);
    assert.ok(wrapped.length > 10);
    assert.equal(wrapped.join(''), paragraph);
    assert.ok(wrapped.every((line) => measure(line) <= 10));
    assert.ok(wrapped.find((line) => line.includes('👩🏾‍🔧')));
    assert.deepEqual(wrapPngText('段落一\n段落二', 10, measure), ['段落一', '段落二']);
  });
});
