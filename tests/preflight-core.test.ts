import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  configurationPreflight,
  draftConfig,
  evaluateEstimate,
  recommendEquipment,
  recommendationPreflight,
  slotCounts,
  type EstimateConfig,
  type EstimateInput,
} from '@laundrylaunch/estimate-core'
import { syntheticConfig, syntheticInput, SYNTHETIC_MARKER } from './fixtures/synthetic.ts'

const noPrices = (c: EstimateConfig): EstimateConfig => {
  c.pricing.transport = null
  c.pricing.signage = null
  c.pricing.taxRate = null
  Object.keys(c.pricing.utilities).forEach((key) => {
    c.pricing.utilities[key as keyof EstimateConfig['pricing']['utilities']] = null
  })
  c.decoration = { A: null, B: null, C: null }
  c.region = c.region.map((region) => ({ ...region, multiplier: null }))
  c.equipment = c.equipment.map((spec) => ({ ...spec, price: null }))
  c.tanks = c.tanks.map((tank) => ({ ...tank, price: null }))
  c.fixtures = c.fixtures.map((fixture) => ({ ...fixture, price: null }))
  return c
}

const cleanInput = (): EstimateInput => syntheticInput()

describe('R1：價格之前的獨立設備與空間預檢', () => {
  test('原始草稿規格全為未確認：保留實體槽統計，不宣稱可行／價格，不自造推薦', () => {
    const input = cleanInput()
    const out = configurationPreflight(input, draftConfig)
    assert.equal(out.status, 'pending')
    assert.ok(out.reasons.length > 0)
    assert.ok(out.suggestions.length > 0)
    assert.deepEqual(out.counts, { physical: 4, washers: 2, dryers: 2, shared: 1, washingUnits: 3 })
    assert.equal(out.space?.layout ?? null, null)
    assert.equal(evaluateEstimate(input, draftConfig).range, null)
    const recommended = recommendEquipment({ ...input, mode: 'recommended' }, draftConfig)
    assert.equal(recommended.status, 'pending')
    assert.equal(recommended.equipment, null)
  })

  test('完整合成幾何／機電資料可完成預檢而無任何價、稅、地區或裝潢費', () => {
    const input = cleanInput()
    const c = noPrices(syntheticConfig())
    const siteOnly = {
      areaPing: input.areaPing, shape: input.shape, gas: input.gas,
      naturalGasConnection: input.naturalGasConnection,
      waterTowerLocation: input.waterTowerLocation, equipment: input.equipment,
    }
    const out = configurationPreflight(siteOnly, c)
    assert.equal(out.status, 'ready', out.reasons.join('; '))
    assert.ok(out.space && out.space.layout !== null)
    assert.equal(Object.hasOwn(out, 'range'), false)
    assert.equal(evaluateEstimate(input, c).status, 'pending')
    assert.equal(evaluateEstimate(input, c).range, null)
    c.pricing.taxRate = 99
    assert.equal(configurationPreflight(siteOnly, c).status, 'ready')
    assert.equal(evaluateEstimate(input, c).range, null)
  })

  test('面積越界、未知形狀及不完整天然氣條件屬可判斷無效，即使價格尚未知', () => {
    const c = noPrices(syntheticConfig())
    const input = cleanInput()
    for (const areaPing of [0, 19, 20.1, 31.5, 99.9, 101, NaN, Infinity]) {
      const sample = { ...input, areaPing }
      assert.equal(configurationPreflight(sample, c).status, 'invalid')
      assert.equal(evaluateEstimate(sample, c).status, 'invalid')
      const recommended = recommendEquipment({ ...sample, mode: 'recommended' }, c)
      assert.equal(recommended.status, 'invalid')
      assert.equal(recommended.equipment, null)
    }
    assert.equal(configurationPreflight({ ...input, shape: '1:7' as EstimateInput['shape'] }, c).status, 'invalid')
    assert.equal(configurationPreflight({ ...input, gas: 'natural', naturalGasConnection: null }, c).status, 'invalid')
    assert.equal(configurationPreflight({ ...input, equipment: [{ id: 'EQ-HCT020', quantity: 65 }] }, c).status, 'invalid')
    assert.equal(configurationPreflight({ ...input, equipment: [] }, c).status, 'invalid')
  })

  test('合成部分規格明確超過推估短邊，其他機型、附屬、價格未知也不能改列 pending', () => {
    const c = noPrices(syntheticConfig())
    c.status = 'draft'
    const first = c.equipment.find(({ id }) => id === 'EQ-HCT020')
    const other = c.equipment.find(({ id }) => id === 'EQ-006')
    assert.ok(first?.dimensions && other)
    first.dimensions.depthMm = 4_000
    other.dimensions = null
    c.fixtures = c.fixtures.map((f) => ({ ...f, footprint: null }))
    const input: EstimateInput = { ...cleanInput(), areaPing: 20, shape: '1:3' }
    const out = configurationPreflight(input, c)
    assert.equal(out.status, 'invalid', out.reasons.join('; '))
    assert.ok(out.reasons.length > 0)
    assert.ok(out.suggestions.length > 0)
    const full = evaluateEstimate(input, c)
    assert.equal(full.status, 'invalid', full.reasons.join('; '))
    assert.equal(full.range, null)
  })

  test('已知 LPG 專用機在天然氣條件下立即攔截，其他規格／價格缺漏不是藉口', () => {
    const c = noPrices(syntheticConfig())
    c.status = 'draft'
    const device = c.equipment.find(({ id }) => id === 'EQ-006')
    assert.ok(device)
    device.dimensions = null
    const input: EstimateInput = { ...cleanInput(), gas: 'natural', naturalGasConnection: 'unknown' }
    const out = configurationPreflight(input, c)
    assert.equal(out.status, 'invalid', out.reasons.join('; '))
    assert.ok(out.reasons.length > 0)
    assert.ok(out.suggestions.length > 0)
    assert.equal(evaluateEstimate(input, c).status, 'invalid')
    assert.equal(evaluateEstimate(input, c).range, null)
  })

  test('同樣合成場地無可證明的衝突但能源、維修或配件尺寸不明，必須 pending', () => {
    const input = cleanInput()
    for (const clear of [
      (c: EstimateConfig) => { c.equipment[0].dimensions = null },
      (c: EstimateConfig) => { c.equipment[0].serviceClearanceMm = null },
      (c: EstimateConfig) => { c.equipment[0].gas = null; c.equipment[0].gasTypes = null },
      (c: EstimateConfig) => { c.fixtures[0].footprint = null },
      (c: EstimateConfig) => { c.tanks[0].footprint = null },
    ]) {
      const c = noPrices(syntheticConfig())
      clear(c)
      const out = configurationPreflight(input, c)
      assert.equal(out.status, 'pending', out.reasons.join('; '))
      assert.ok(out.reasons.length > 0)
      assert.equal(out.space?.layout ?? null, null)
      assert.equal(evaluateEstimate(input, c).range, null)
    }
  })

  test('完整但未核實的 draft 規格仍不能升格可行，與合成 test 內部用途區隔', () => {
    const c = noPrices(syntheticConfig())
    c.status = 'draft'
    const out = configurationPreflight(cleanInput(), c)
    assert.equal(out.status, 'pending')
    assert.ok(out.reasons.length > 0)
    assert.equal(evaluateEstimate(cleanInput(), c).range, null)
  })

  test('推薦及手選共用預檢，推薦不可挑選無法通過預檢的合成機組', () => {
    const c = syntheticConfig()
    const input = cleanInput()
    const result = recommendEquipment({ ...input, mode: 'recommended' }, c)
    assert.equal(result.status, 'test', result.reasons.join('; '))
    assert.ok(result.equipment)
    const checked = configurationPreflight({ ...input, equipment: result.equipment }, c)
    assert.equal(checked.status, 'ready')
    assert.equal(evaluateEstimate({ ...input, equipment: result.equipment }, c).status, 'test')
    for (const spec of c.equipment) {
      assert.ok(spec.dimensions)
      spec.dimensions.depthMm = 12_000
    }
    const invalid = recommendEquipment({ ...input, mode: 'recommended' }, c)
    assert.notEqual(invalid.status, 'ready')
    assert.notEqual(invalid.status, 'test')
    assert.equal(invalid.equipment, null)
    assert.equal(configurationPreflight(input, c).status, 'invalid')
    assert.equal(evaluateEstimate(input, c).status, 'invalid')
  })

  test('未選裝潢或地區費的推薦預檢獨立、有界且不返回設備或價；全已知無解不能早退 pending', () => {
    const input = cleanInput()
    const siteOnly = {
      areaPing: input.areaPing, shape: input.shape, gas: input.gas,
      naturalGasConnection: input.naturalGasConnection, waterTowerLocation: input.waterTowerLocation,
    }
    const c = noPrices(syntheticConfig())
    const known = recommendationPreflight(siteOnly, c)
    assert.equal(known.status, 'ready', known.reasons.join('; '))
    assert.ok(known.candidatesChecked > 0 && known.candidatesChecked <= 216)
    assert.equal(Object.hasOwn(known, 'equipment'), false)
    assert.equal(Object.hasOwn(known, 'range'), false)
    const pending = recommendationPreflight(siteOnly, draftConfig)
    assert.equal(pending.status, 'pending')
    assert.ok(pending.reasons.length > 0)
    for (const spec of c.equipment) {
      assert.ok(spec.dimensions)
      spec.dimensions.depthMm = 12_000
    }
    c.status = 'draft'
    const impossible = recommendationPreflight(siteOnly, c)
    assert.equal(impossible.status, 'invalid', impossible.reasons.join('; '))
    assert.ok(impossible.suggestions.length > 0)
    assert.ok(impossible.candidatesChecked > 0 && impossible.candidatesChecked <= 216)
    const recommend = recommendEquipment({ ...input, mode: 'recommended' }, c)
    assert.equal(recommend.status, 'invalid', recommend.reasons.join('; '))
    assert.equal(recommend.equipment, null)
  })

  test('一般下洗上烘合成類型：實體一機、獨立一洗一烘；不改動八款正式清單', () => {
    const c = noPrices(syntheticConfig())
    const template = c.equipment.find(({ kind }) => kind === 'washerDryer')
    assert.ok(template)
    const stack = {
      ...template,
      id: 'SYNTH-STACK',
      model: SYNTHETIC_MARKER + '-STACK-PAIR',
      kind: 'stackWasherDryer' as const,
    }
    c.equipment = [stack]
    const expected = { physical: 3, washers: 3, dryers: 3, shared: 0, washingUnits: 3 }
    assert.deepEqual(slotCounts([{ spec: stack, quantity: 3 }]), expected)
    const input = { ...cleanInput(), equipment: [{ id: stack.id, quantity: 3 }] }
    const out = configurationPreflight(input, c)
    assert.equal(out.status, 'ready', out.reasons.join('; '))
    assert.deepEqual(out.counts, expected)
    assert.deepEqual(draftConfig.equipment.filter((item) => item.kind === 'stackWasherDryer').map((item) => item.model), ['HSG030', 'HSG050'])
    assert.equal(draftConfig.equipment.find((item) => item.model === 'HSG030')?.verification, 'pending')
  })
})
