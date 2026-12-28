import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { draftConfig } from '@laundrylaunch/estimate-core'
import {
  areaChoices, isArea, parseSavedDraft, serializeDraft, stepComplete, stepsFor, toEstimateInput,
  type Answers,
} from '../apps/public-estimator/src/features/estimate/draft.ts'
import {
  createWizardPreflightCache, equipmentPreflight, guardedStep, preflightSignature,
} from '../apps/public-estimator/src/features/estimate/preflight.ts'
import { syntheticConfig, syntheticInput } from './fixtures/synthetic.ts'

const ids = new Set(draftConfig.equipment.map((item) => item.id))

describe('R1：公開問答預檢、恢復及整數坪數', () => {
  test('坪數 20～100 的 81 個整數選項，沒有空洞；非整數不前進', () => {
    assert.deepEqual(areaChoices, Array.from({ length: 81 }, (_, i) => i + 20))
    for (const areaPing of areaChoices) assert.ok(isArea(areaPing))
    for (const areaPing of [19, 20.1, 30.5, 99.9, 100.1, 101, NaN, Infinity, '32']) {
      assert.equal(isArea(areaPing), false)
    }
    assert.equal(stepComplete('area', { areaPing: 20 }), true)
    assert.equal(stepComplete('area', { areaPing: 100 }), true)
    assert.equal(stepComplete('area', { areaPing: 31.5 }), false)
    assert.equal(toEstimateInput({ ...syntheticInput(), areaPing: 31.5 }), null)
    assert.equal(stepsFor(syntheticInput())[stepsFor(syntheticInput()).indexOf('area') + 1], 'shape')
  })

  test('已知無解時，下一步、返回修改及任一資料跳轉都不能繞過設備預檢', () => {
    const c = syntheticConfig()
    const target = c.equipment.find(({ id }) => id === 'EQ-HCT020')
    assert.ok(target?.dimensions)
    target.dimensions.depthMm = 4_000
    c.pricing.taxRate = null
    const impossible: Answers = { ...syntheticInput(), areaPing: 20, shape: '1:3' }
    const result = equipmentPreflight(impossible, c)
    assert.ok(result)
    assert.equal(result.status, 'invalid')
    assert.ok(result.reasons.length > 0)
    assert.ok(result.suggestions.length > 0)
    for (const next of ['decoration', 'confirm', 'result'] as const) {
      assert.equal(guardedStep(next, impossible, c), 'equipment')
      assert.equal(guardedStep(next, impossible, c, true), 'equipment')
    }
    // 完成選項尚不等於允許往前；回頭調整早期條件仍可操作。
    assert.equal(guardedStep('area', impossible, c), 'area')
    assert.equal(guardedStep('shape', impossible, c), 'shape')
    const corrected: Answers = { ...impossible, areaPing: 50, shape: '1:1' }
    assert.equal(guardedStep('confirm', corrected, c), 'confirm')
  })

  test('儲存舊 result 後，恢復及跳轉仍重新檢查現行設備相容性', () => {
    const now = Date.UTC(2026, 11, 28, 7)
    const c = syntheticConfig()
    const input: Answers = { ...syntheticInput(), gas: 'natural', naturalGasConnection: 'existing' }
    // 保存檔聲稱已到 result，並不代表現行機型的 LPG 專用條件仍合法。
    const saved = parseSavedDraft(serializeDraft('result', input, 'previous-synthetic-version', now), ids, now)
    assert.ok(saved)
    assert.equal(saved.step, 'result')
    assert.equal(guardedStep(saved.step, saved.answers, c), 'equipment')
    assert.equal(guardedStep(saved.step, saved.answers, c, true), 'equipment')
  })

  test('歷史小數坪數不被靜默四捨五入：返回 area 重新選整數', () => {
    const now = Date.UTC(2026, 11, 28, 7)
    const old = { ...syntheticInput(), areaPing: 31.5 }
    const saved = parseSavedDraft(serializeDraft('result', old, 'older-synthetic-version', now), ids, now)
    assert.ok(saved)
    assert.equal(saved.answers.areaPing, undefined)
    assert.equal(saved.step, 'area')
    assert.equal(guardedStep('result', saved.answers, draftConfig), 'area')
  })

  test('規格未知的 draft 僅能以 pending 非正式需求流程保留，不將未知當成有效配置', () => {
    const answers = syntheticInput()
    const pending = equipmentPreflight(answers, draftConfig)
    assert.ok(pending)
    assert.equal(pending.status, 'pending')
    assert.equal(pending.space?.layout ?? null, null)
    assert.equal(guardedStep('confirm', answers, draftConfig), 'equipment')
    assert.equal(guardedStep('result', answers, draftConfig), 'equipment')
    assert.equal(guardedStep('confirm', answers, draftConfig, true), 'confirm')
    assert.equal(guardedStep('result', answers, draftConfig, true), 'result')
    assert.notEqual(preflightSignature(answers, draftConfig), preflightSignature({ ...answers, gas: 'natural' }, draftConfig))
    assert.notEqual(preflightSignature(answers, draftConfig), preflightSignature({ ...answers, areaPing: 32 }, draftConfig))
    assert.notEqual(preflightSignature(answers, draftConfig), preflightSignature({ ...answers, county: '彰化縣', district: '彰化市' }, draftConfig))
    assert.notEqual(preflightSignature(answers, draftConfig), preflightSignature({ ...answers, equipment: [{ id: 'EQ-HCT020', quantity: 2 }] }, draftConfig))
    assert.notEqual(preflightSignature(answers, draftConfig), preflightSignature(answers, { ...draftConfig, configVersion: 'another-version' }))
  })

  test('智慧推薦不繼承舊手選的違法條件；未知仍回 pending、無假配置', () => {
    const c = syntheticConfig()
    const input: Answers = {
      ...syntheticInput(), mode: 'recommended',
      equipment: [{ id: 'INVALID-SAVED-SELECTION', quantity: 999 }],
    }
    const preflight = equipmentPreflight(input, draftConfig)
    assert.ok(preflight)
    assert.equal(preflight.status, 'pending')
    assert.equal(guardedStep('confirm', input, draftConfig), 'equipment')
    assert.equal(guardedStep('confirm', input, draftConfig, true), 'confirm')
    // 完整合成資料時無論是否有推薦，舊手選 ID 不能變成推薦的一部分。
    const testResult = equipmentPreflight(input, c)
    assert.ok(testResult)
    assert.notEqual(testResult.status, 'invalid', testResult.reasons.join('; '))
    assert.deepEqual(toEstimateInput(input)?.equipment, [])
    const beforeDecoration: Answers = { ...input }
    delete beforeDecoration.decoration
    const early = equipmentPreflight(beforeDecoration, c)
    assert.equal(early.status, 'ready', early.reasons.join('; '))
    assert.equal(early.candidate, null)
    assert.equal(guardedStep('decoration', beforeDecoration, c), 'decoration')
  })

  test('推薦模式若所有合成候選皆已知無解，也不能使用 pending 接受繞過', () => {
    const c = syntheticConfig()
    for (const device of c.equipment) {
      assert.ok(device.dimensions)
      device.dimensions.depthMm = 12_000
    }
    const input: Answers = { ...syntheticInput(), mode: 'recommended' }
    // 先於裝潢選擇即可發現 known-invalid；價格不可遮蔽空間條件。
    delete input.decoration
    c.pricing.taxRate = null
    c.status = 'draft'
    const verdict = equipmentPreflight(input, c)
    assert.ok(verdict)
    assert.equal(verdict.status, 'invalid', verdict.reasons.join('; '))
    assert.equal(guardedStep('decoration', input, c), 'equipment')
    assert.equal(guardedStep('decoration', input, c, true), 'equipment')
    const complete: Answers = { ...input, decoration: 'A' }
    assert.equal(guardedStep('result', complete, c), 'equipment')
    assert.equal(guardedStep('result', complete, c, true), 'equipment')
  })
})

test('同條件重複渲染重用預檢，推薦裝潢／配置／版本改變立即重算', () => {
  let calls = 0;
  const checked = createWizardPreflightCache((answers, config) => {
    calls += 1;
    return equipmentPreflight(answers, config);
  });
  const manual = syntheticInput();
  const first = checked(manual, draftConfig);
  assert.strictEqual(checked({ ...manual }, draftConfig), first);
  assert.strictEqual(checked({ ...manual, decoration: 'C' }, draftConfig), first);
  assert.equal(calls, 1);
  checked({ ...manual, areaPing: 33 }, draftConfig);
  assert.equal(calls, 2);
  const recommended = { ...manual, mode: 'recommended' as const };
  checked(recommended, draftConfig);
  checked({ ...recommended, decoration: 'C' }, draftConfig);
  assert.equal(calls, 4);
  checked(recommended, { ...draftConfig, configVersion: 'new-client-version' });
  assert.equal(calls, 5);
  checked(recommended, draftConfig);
  assert.equal(calls, 6);
});
