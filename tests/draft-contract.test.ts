import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  draftConfig,
  evaluateEstimate,
  isProductionReady,
  recommendEquipment,
  validateConfig,
  type EstimateInput,
} from '@laundrylaunch/estimate-core'

const regularDraftInput = (): EstimateInput => ({
  county: '臺中市',
  district: '西屯區',
  areaPing: 32,
  shape: '1:1.5',
  gas: 'lpg',
  naturalGasConnection: null,
  waterTowerLocation: 'indoor',
  decoration: 'B',
  equipment: [{ id: 'EQ-HCT020', quantity: 2 }, { id: 'EQ-006', quantity: 1 }],
  mode: 'manual',
})

const noSelection = (input: EstimateInput): Omit<EstimateInput, 'equipment'> => {
  const { equipment, ...rest } = input
  void equipment
  return rest
}

describe('版本與發布門檻', () => {
  test('草稿具備可讀結構，但不能通過正式發布門檻', () => {
    assert.equal(draftConfig.status, 'draft')
    assert.equal(validateConfig(draftConfig).ok, true)
    const gate = isProductionReady(draftConfig)
    assert.equal(gate.ok, false)
    assert.ok(gate.errors.length > 0)
  })

  test('只改 status 不能讓草稿成為正式估價設定', () => {
    const falselyPromoted = { ...structuredClone(draftConfig), status: 'production' } as const
    assert.equal(isProductionReady(falselyPromoted).ok, false)
    assert.equal(validateConfig(falselyPromoted).ok, false)
    assert.equal(evaluateEstimate(regularDraftInput(), falselyPromoted).range, null)
  })

  test('未知 schema、重複機型 ID、無效資料形態不能匯入', () => {
    assert.equal(validateConfig(null).ok, false)
    assert.equal(validateConfig([]).ok, false)
    const newerSchema = { ...structuredClone(draftConfig), schemaVersion: 999 }
    assert.equal(validateConfig(newerSchema).ok, false)
    const duplicate = structuredClone(draftConfig)
    const first = duplicate.equipment[0]
    assert.ok(first)
    duplicate.equipment.push({ ...first, model: 'SYNTHETIC-DUPLICATE' })
    assert.equal(validateConfig(duplicate).ok, false)
  })

  test('A 草稿僅含使用者指定八款 ID、型號與待核分類，未將 HCT/HSG 當舊機別名', () => {
    const inventory = draftConfig.equipment.map(({ id, model, kind }) => [id, model, kind])
    assert.deepEqual(inventory, [
      ['EQ-HCT020', 'HCT020', 'washer'], ['EQ-HCT030', 'HCT030', 'washer'], ['EQ-HCT040', 'HCT040', 'washer'],
      ['EQ-HSG030', 'HSG030', 'stackWasherDryer'], ['EQ-HSG050', 'HSG050', 'stackWasherDryer'], ['EQ-006', 'HTT30', 'stackDryer'],
      ['EQ-007', 'WD6-11', 'washerDryer'], ['EQ-008', 'WD6-18', 'washerDryer'],
    ])
  })
})

describe('缺值與空間輸入不出價', () => {
  test('草稿手選及智慧推薦均不發出金額或虛構推薦', () => {
    const input = regularDraftInput()
    const result = evaluateEstimate(input, draftConfig)
    assert.equal(result.status, 'pending')
    assert.equal(result.range, null)
    assert.ok(result.reasons.length > 0)
    const recommended = recommendEquipment({ ...noSelection(input), mode: 'recommended' }, draftConfig)
    assert.equal(recommended.status, 'pending')
    assert.equal(recommended.equipment, null)
    assert.ok(recommended.reasons.length > 0)
  })

  test('20 坪及 100 坪邊界保留可進行草稿，區間外或非有限面積無報價', () => {
    for (const areaPing of [20, 100]) {
      const result = evaluateEstimate({ ...regularDraftInput(), areaPing }, draftConfig)
      assert.equal(result.status, 'pending')
      assert.equal(result.range, null)
    }
    for (const areaPing of [0, 19.99, 100.01, Infinity, NaN]) {
      const result = evaluateEstimate({ ...regularDraftInput(), areaPing }, draftConfig)
      assert.equal(result.status, 'invalid', `應拒絕 ${String(areaPing)} 坪`)
      assert.equal(result.range, null)
    }
  })

  test('未知形狀、氣種、數量與不一致的天然氣條件不得變成估價', () => {
    const input = regularDraftInput()
    const invalidInputs: EstimateInput[] = [
      { ...input, shape: '1:7' as EstimateInput['shape'] },
      { ...input, gas: 'pending' as EstimateInput['gas'] },
      { ...input, gas: 'natural', naturalGasConnection: null },
      { ...input, equipment: [{ id: 'NOT-A-MODEL', quantity: 1 }] },
      { ...input, equipment: [{ id: 'EQ-HCT020', quantity: 0 }] },
      { ...input, equipment: [{ id: 'EQ-HCT020', quantity: 1.5 }] },
      { ...input, equipment: [{ id: 'EQ-HCT020', quantity: Number.MAX_SAFE_INTEGER }] },
    ]
    for (const candidate of invalidInputs) {
      const result = evaluateEstimate(candidate, draftConfig)
      assert.notEqual(result.status, 'ready')
      assert.equal(result.range, null)
    }
  })
})
