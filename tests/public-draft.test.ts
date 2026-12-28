import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { counties, districtsByCounty, isDistrict } from '../apps/public-estimator/src/features/estimate/areas.ts'
import {
  MAX_AGE_MS,
  parseSavedDraft,
  reachableStep,
  serializeDraft,
  stepsFor,
  toEstimateInput,
  type Answers,
} from '../apps/public-estimator/src/features/estimate/draft.ts'

const ids = new Set(['EQ-HCT020', 'EQ-006'])
const version = 'draft-test-only'
const now = Date.UTC(2026, 11, 28, 7)
const answers = (): Answers => ({
  county: '臺中市', district: '西屯區', areaPing: 32, shape: '1:1.5',
  gas: 'lpg', naturalGasConnection: null, waterTowerLocation: 'roof',
  mode: 'manual', equipment: [{ id: 'EQ-HCT020', quantity: 1 }, { id: 'EQ-006', quantity: 1 }],
  decoration: 'A',
})

describe('公開問答：純邏輯驗證，非 DOM 實機', () => {
  test('官方靜態區域表包含 22 個縣市、368 個鄉鎮市區且縣市區配對正確', () => {
    assert.equal(counties.length, 22)
    assert.equal(Object.values(districtsByCounty).reduce((count, items) => count + items.length, 0), 368)
    assert.equal(isDistrict('臺中市', '西屯區'), true)
    assert.equal(isDistrict('高雄市', '西屯區'), false)
    assert.equal(isDistrict('澎湖縣', '馬公市'), true)
  })

  test('桶裝瓦斯跳過接管題，天然氣不可跳過，返回點向最前未完成題修正', () => {
    const lpg = answers()
    const natural = { ...lpg, gas: 'natural' as const }
    assert.equal(stepsFor(lpg).includes('connection'), false)
    assert.equal(stepsFor(natural).includes('connection'), true)
    assert.equal(reachableStep('confirm', natural), 'connection')
    assert.equal(reachableStep('confirm', { ...lpg, district: '信義區' }), 'district')
    assert.equal(toEstimateInput(natural), null)
    assert.equal(toEstimateInput({ ...natural, naturalGasConnection: 'unknown' })?.gas, 'natural')
    assert.equal(toEstimateInput({ ...lpg, gas: 'lpg', naturalGasConnection: 'existing' })?.naturalGasConnection, null)
  })

  test('手選必須有設備，智慧推薦不挾帶舊手選設備，非法坪數不產生輸入', () => {
    const input = answers()
    assert.equal(toEstimateInput({ ...input, equipment: [] }), null)
    const next = toEstimateInput({ ...input, mode: 'recommended' })
    assert.ok(next)
    assert.deepEqual(next.equipment, [])
    for (const areaPing of [19.99, 100.01, Infinity, NaN]) {
      assert.equal(toEstimateInput({ ...input, areaPing }), null)
    }
  })

  test('同版本保存及讀回保留答案，30 日邊界、未來時鐘與無效 JSON 拒絕', () => {
    const original = answers()
    const restored = parseSavedDraft(serializeDraft('confirm', original, version, now - 1), ids, now)
    assert.ok(restored)
    assert.equal(restored.step, 'confirm')
    assert.equal(restored.configVersion, version)
    assert.deepEqual(restored.answers, original)
    assert.ok(parseSavedDraft(serializeDraft('confirm', original, version, now - MAX_AGE_MS + 1), ids, now))
    for (const savedAt of [now - MAX_AGE_MS, now - MAX_AGE_MS - 1, now + 1]) {
      assert.equal(parseSavedDraft(serializeDraft('confirm', original, version, savedAt), ids, now), null)
    }
    assert.equal(parseSavedDraft('{bad JSON', ids, now), null)
    assert.equal(parseSavedDraft('x'.repeat(8_193), ids, now), null)
  })

  test('輸入版本錯誤拒絕；不信任儲存內容中的價格、門牌和過時設備', () => {
    const original = {
      ...answers(), equipment: [{ id: 'REMOVED', quantity: 2 }],
      price: 123_456_789, exactAddress: '合成測試地址，不是客戶資料',
    }
    const raw = serializeDraft('result', original, 'older-test-version', now)
    const restored = parseSavedDraft(raw, ids, now)
    assert.ok(restored)
    assert.equal(restored.configVersion, 'older-test-version')
    assert.equal(restored.step, 'equipment')
    assert.equal(Object.hasOwn(restored.answers, 'price'), false)
    assert.equal(Object.hasOwn(restored.answers, 'exactAddress'), false)
    assert.equal(restored.answers.equipment, undefined)
    assert.equal(parseSavedDraft(raw.replace('"schemaVersion":1', '"schemaVersion":77'), ids, now), null)
  })
})
