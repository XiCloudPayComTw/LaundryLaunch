import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { draftConfig, isProductionReady, validateConfig } from '@laundrylaunch/estimate-core'
import { checkEditor, initialText, maxBytes, stringify } from '../apps/offline-manager/src/config-editor.ts'
import { band, calculatePricing, utilityCounts } from '../packages/estimate-core/src/pricing.ts'
import { syntheticConfig, syntheticInput } from './fixtures/synthetic.ts'

describe('可公開資料邊界與離線純邏輯', () => {
  test('草稿每款設備未確認，不混入型錄候選、假照片或價格', () => {
    for (const item of draftConfig.equipment) {
      assert.equal(item.verification, 'pending')
      assert.equal(item.price, null)
      assert.equal(item.dimensions, null)
      assert.equal(item.washKg, null)
      assert.equal(item.dryKg, null)
      assert.equal(item.gasTypes, null)
      assert.equal(item.photo, null)
      assert.equal(item.photoVerified, false)
    }
    assert.equal(draftConfig.pricing.taxRate, null)
  })

  test('離線編輯器初始資料、合成測試設定往返，test 不會升格 production', () => {
    const initial = checkEditor(initialText())
    assert.ok(initial.ok)
    assert.deepEqual(initial.config, draftConfig)
    const fixture = syntheticConfig()
    const parsed = checkEditor(stringify(fixture))
    assert.ok(parsed.ok)
    assert.deepEqual(parsed.config, fixture)
    assert.match(parsed.description, /測試/)
    assert.equal(isProductionReady(parsed.config).ok, false)
  })

  test('未知私有欄位、超大 JSON、無效價格及未授權網址被拒絕', () => {
    assert.equal(checkEditor('{"__proto__":{}}').ok, false)
    assert.equal(checkEditor('not JSON').ok, false)
    assert.equal(checkEditor('a'.repeat(maxBytes + 1)).ok, false)
    assert.equal(checkEditor(JSON.stringify({ ...draftConfig, privateCost: 99 })).ok, false)
    const invalid = syntheticConfig()
    const first = invalid.equipment[0]
    assert.ok(first?.price)
    first.price.amount = -1
    assert.equal(validateConfig(invalid).ok, false)
    assert.equal(checkEditor(stringify(invalid)).ok, false)
    const hotlink = structuredClone(draftConfig)
    const device = hotlink.equipment[0]
    assert.ok(device)
    device.photo = 'https://example.invalid/not-approved.png'
    assert.equal(validateConfig(hotlink).ok, false)
  })

  test('錯誤稅率、權重、機電矛盾均不接受；明確合成 0 元與 null 有別', () => {
    const invalid = syntheticConfig()
    invalid.pricing.taxRate = 5
    invalid.recommendation.balance = 30
    const motor = invalid.equipment.find(({ id }) => id === 'EQ-006')
    assert.ok(motor)
    motor.gasTypes = []
    const results = validateConfig(invalid)
    assert.equal(results.ok, false)
    assert.match(results.errors.join(' '), /taxRate/)
    assert.match(results.errors.join(' '), /recommendation/)
    assert.match(results.errors.join(' '), /gasTypes/)
    const explicit = syntheticConfig()
    explicit.pricing.signage = { amount: 0, taxIncluded: true }
    assert.equal(validateConfig(explicit).ok, true)
    assert.equal(isProductionReady(explicit).ok, false)
  })
})

describe('計價獨立核算：金額與級距', () => {
  test('設備不按槽數重複加工程；計價 exact cents 合成驗算', () => {
    const c = syntheticConfig()
    const input = syntheticInput()
    const selected = input.equipment.map(({ id, quantity }) => {
      const spec = c.equipment.find((item) => item.id === id)
      assert.ok(spec)
      return { spec, quantity }
    })
    const tank = c.tanks.find(({ tier }) => tier === 1_000)
    assert.ok(tank)
    assert.deepEqual(utilityCounts(selected), { electricity: 4, water: 3, drainage: 3, exhaust: 2, gas: 1 })
    assert.equal(calculatePricing(input, c, selected, tank, 1).totalCents, 84_382_400)
    assert.equal(calculatePricing(input, c, selected, tank, 1.35).totalCents, 89_850_441)
    c.pricing.taxRate = null
    assert.equal(calculatePricing(input, c, selected, tank, 1).totalCents, null)
    c.pricing.taxRate = 0.05
    c.pricing.signage = { amount: 0, taxIncluded: true }
    assert.equal(calculatePricing(input, c, selected, tank, 1).totalCents, 82_682_400)
    c.pricing.signage = null
    assert.equal(calculatePricing(input, c, selected, tank, 1).totalCents, null)
  })

  test('5 萬級距整點不多跳，1 分錢越界才進位或捨去', () => {
    assert.deepEqual(band(100_000_000), { min: 900_000, max: 1_100_000 })
    assert.deepEqual(band(100_000_001), { min: 900_000, max: 1_150_000 })
    assert.deepEqual(band(99_999_999), { min: 850_000, max: 1_100_000 })
  })
})
