import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  evaluateEstimate,
  isProductionReady,
  recommendEquipment,
  validateConfig,
  waterTowerTier,
  type EstimateConfig,
  type EstimateInput,
} from '@laundrylaunch/estimate-core'
import { syntheticConfig, syntheticInput, workRate } from './fixtures/synthetic.ts'

const requireTest = (input: EstimateInput, config: EstimateConfig) => {
  const result = evaluateEstimate(input, config)
  assert.equal(result.status, 'test', result.reasons.join('; '))
  assert.ok(result.range)
  assert.ok(result.space)
  assert.ok(result.counts)
  return { ...result, range: result.range, space: result.space, counts: result.counts }
}

describe('合成案例：實體台數、坪數、保守空間', () => {
  test('混合機型分開統計實體台數、洗槽、烘槽及共享槽', () => {
    const { counts } = requireTest(syntheticInput(), syntheticConfig())
    assert.deepEqual(counts, { physical: 4, washers: 2, dryers: 2, shared: 1, washingUnits: 3 })
  })

  test('容錯只扣一次，形狀推算維持比例且可用面積一致', () => {
    const input = syntheticInput()
    const { space } = requireTest(input, syntheticConfig())
    assert.ok(Math.abs(space.nominalM2 - input.areaPing * 3.305785) < 0.001)
    assert.ok(Math.abs(space.usableM2 - space.nominalM2 * 0.9) < 0.001)
    assert.ok(Math.abs(space.shortMm * space.longMm / 1e6 - space.usableM2) < 0.03)
    assert.ok(Math.abs(space.longMm / space.shortMm - 1.5) < 0.001)
    assert.ok(space.layout === 'single' || space.layout === 'double')
    assert.ok(space.occupiedM2 !== null && space.occupiedM2 <= space.usableM2)
  })

  test('相同坪數改成狹長形，最小短邊不足不能通過', () => {
    const config = syntheticConfig()
    const largest = config.equipment.find((item) => item.id === 'EQ-HCT020')
    assert.ok(largest?.dimensions)
    largest.dimensions.depthMm = 2_670
    const input: EstimateInput = { ...syntheticInput(), areaPing: 20, shape: '1:1', waterTowerLocation: 'outdoor' }
    requireTest(input, config)
    const slender = evaluateEstimate({ ...input, shape: '1:3' }, config)
    assert.equal(slender.status, 'invalid', slender.reasons.join('; '))
    assert.equal(slender.range, null)
    assert.ok(slender.reasons.length > 0)
  })

  test('室內水塔實際預留空間，改室外或屋頂不重扣亦不加基本費', () => {
    const config = syntheticConfig()
    const input = syntheticInput()
    const indoor = requireTest(input, config)
    const outdoors = requireTest({ ...input, waterTowerLocation: 'outdoor' }, config)
    const roof = requireTest({ ...input, waterTowerLocation: 'roof' }, config)
    assert.ok((indoor.space.occupiedM2 ?? 0) > (outdoors.space.occupiedM2 ?? 0))
    assert.equal(outdoors.space.occupiedM2, roof.space.occupiedM2)
    assert.deepEqual(indoor.range, outdoors.range)
    assert.deepEqual(roof.range, outdoors.range)
    const oversized = config.tanks.find(({ tier }) => tier === 1_000)
    assert.ok(oversized)
    oversized.footprint = { widthMm: 12_000, depthMm: 14_000 }
    assert.equal(evaluateEstimate(input, config).status, 'invalid')
    requireTest({ ...input, waterTowerLocation: 'roof' }, config)
  })

  test('相鄰間隙、維修入口與中島端側走道單獨保留', () => {
    const input: EstimateInput = {
      ...syntheticInput(), equipment: [{ id: 'EQ-HCT020', quantity: 2 }],
      waterTowerLocation: 'outdoor',
    }
    const baseline = requireTest(input, syntheticConfig()).space
    assert.equal(baseline.layout, 'single')
    assert.ok(baseline.occupiedM2 !== null)
    const gap = syntheticConfig()
    gap.spaceRules.equipmentGapMm = 120
    const withGap = requireTest(input, gap).space
    assert.equal(withGap.layout, 'single')
    assert.ok(withGap.occupiedM2 !== null)
    assert.ok(Math.abs(withGap.occupiedM2 - baseline.occupiedM2 - (0.1 * 2.65)) < 0.0001)
    const passage = syntheticConfig()
    passage.spaceRules.serviceDoorMm = 2_000
    const withDoor = requireTest(input, passage).space
    assert.ok(withDoor.occupiedM2 !== null)
    assert.ok(withDoor.occupiedM2 > withGap.occupiedM2)
    const island = syntheticConfig()
    island.spaceRules.islandAisleMm = 1_200
    const withIslandClearance = requireTest(input, island).space
    assert.ok(withIslandClearance.occupiedM2 !== null)
    assert.ok(Math.abs(withIslandClearance.occupiedM2 - baseline.occupiedM2 - (0.2 * 2.9)) < 0.0001)
  })

  test('單排長度不夠時，可用不阻斷中島與維修的雙排；走道再加寬可能無解', () => {
    const config = syntheticConfig()
    const washer = config.equipment.find(({ id }) => id === 'EQ-HCT020')
    assert.ok(washer?.dimensions)
    washer.dimensions.widthMm = 1_000
    const input: EstimateInput = {
      ...syntheticInput(), areaPing: 30, shape: '1:1', waterTowerLocation: 'outdoor',
      equipment: [{ id: 'EQ-HCT020', quantity: 16 }],
    }
    const { space } = requireTest(input, config)
    assert.equal(space.layout, 'double')
    config.spaceRules.doubleAisleMm = 5_000
    const tooWide = evaluateEstimate(input, config)
    assert.equal(tooWide.status, 'invalid')
    assert.equal(tooWide.range, null)
  })

  test('水塔級距邊界不把純烘或烘槽當洗衣設備', () => {
    for (const [count, expected] of [
      [0, null], [1, 1_000], [3, 1_000], [4, 2_000], [5, 2_000],
      [6, 3_000], [10, 3_000], [11, 5_000], [16, 5_000], [17, 'multi'], [24, 'multi'],
    ] as const) {
      assert.equal(waterTowerTier(count), expected)
    }
  })

  test('超量、氣種不相容與必要附屬設施缺漏不出價', () => {
    const config = syntheticConfig()
    const input = syntheticInput()
    const invalid = [
      evaluateEstimate({ ...input, areaPing: 20, equipment: [{ id: 'EQ-HCT020', quantity: 40 }] }, config),
      evaluateEstimate({ ...input, gas: 'natural', naturalGasConnection: 'existing' }, config),
    ]
    for (const result of invalid) {
      assert.equal(result.status, 'invalid', result.reasons.join('; '))
      assert.equal(result.range, null)
    }
    const incomplete = structuredClone(config)
    const kiosk = incomplete.fixtures.find(({ kind }) => kind === 'kiosk')
    assert.ok(kiosk)
    kiosk.footprint = null
    const noKiosk = evaluateEstimate(input, incomplete)
    assert.equal(noKiosk.status, 'pending')
    assert.equal(noKiosk.range, null)
  })
})

describe('合成案例：11 模組、稅、人工區域費與缺值', () => {
  test('含稅與未稅換算一次，原坪數計費、區間向外取整', () => {
    // 逐模組人工驗算：設備 431350、運裝 12180、裝潢 195300、電 27205.5、
    // 水 28370、排水 31790、排風 22281、瓦斯 17797.5、水塔 19950、
    // 附屬 40600、招牌 17000；含稅合計約 843824（才向外取整）。
    const result = requireTest(syntheticInput(), syntheticConfig())
    assert.deepEqual(result.range, { min: 750_000, max: 950_000 })
  })

  test('區域係數只乘指定人工／運輸比例，不乘機台及全部材料', () => {
    const config = syntheticConfig()
    const region = config.region.find(({ county }) => county === '臺中市')
    assert.ok(region)
    region.multiplier = 1.35
    // 增量約 54680，不是整單 ×1.35；含稅約 898504。
    const result = requireTest(syntheticInput(), config)
    assert.deepEqual(result.range, { min: 800_000, max: 1_000_000 })
  })

  test('最低施工費只對適用工程取用；無適用模組時 null 仍可試算', () => {
    const config = syntheticConfig()
    const input = syntheticInput()
    config.pricing.utilities.electricity = workRate(500, 1, 0, 200_000)
    // 改電力為最低 200000，代替原本 27205.5；合計約 1016618.5。
    assert.deepEqual(requireTest(input, config).range, { min: 900_000, max: 1_150_000 })
    const electricOnlyInput = {
      ...input,
      equipment: [{ id: 'EQ-HCT020', quantity: 2 }, { id: 'EQ-007', quantity: 1 }],
    }
    const nonGas = requireTest(electricOnlyInput, config)
    config.pricing.utilities.gas = workRate(0, 0, 0, 1_000_000)
    assert.deepEqual(requireTest(electricOnlyInput, config).range, nonGas.range)
    config.pricing.utilities.gas = null
    assert.deepEqual(requireTest(electricOnlyInput, config).range, nonGas.range)
    const requiredGas = evaluateEstimate(input, config)
    assert.equal(requiredGas.status, 'pending')
    assert.equal(requiredGas.range, null)
  })

  test('單一已選設備、稅、地區價格缺少任何一項均不出價', () => {
    const cases: Array<(config: EstimateConfig) => void> = [
      (config) => { config.pricing.taxRate = null },
      (config) => { config.pricing.signage = null },
      (config) => {
        const equipment = config.equipment.find(({ id }) => id === 'EQ-006')
        assert.ok(equipment)
        equipment.price = null
      },
      (config) => {
        const region = config.region.find(({ county }) => county === '臺中市')
        assert.ok(region)
        region.multiplier = null
      },
    ]
    for (const modify of cases) {
      const config = syntheticConfig()
      modify(config)
      const result = evaluateEstimate(syntheticInput(), config)
      assert.equal(result.status, 'pending', result.reasons.join('; '))
      assert.equal(result.range, null)
    }
  })

  test('已填數值的 draft 不公開合成價格或推薦', () => {
    const config = syntheticConfig()
    config.status = 'draft'
    const input = syntheticInput()
    assert.equal(evaluateEstimate(input, config).range, null)
    const { equipment, ...rest } = input
    void equipment
    assert.equal(recommendEquipment({ ...rest, mode: 'recommended' }, config).equipment, null)
  })

  test('離島走人工，test 設定無論金額完整仍不能發布', () => {
    const config = syntheticConfig()
    assert.equal(validateConfig(config).ok, true)
    assert.equal(isProductionReady(config).ok, false)
    const offshore = evaluateEstimate({ ...syntheticInput(), county: '澎湖縣', district: '馬公市' }, config)
    assert.ok(offshore.status === 'pending' || offshore.status === 'invalid')
    assert.equal(offshore.range, null)
  })

  test('有界推薦只回一組，固定輸入可重現且不靜默改手動選擇', () => {
    const input = syntheticInput()
    const { equipment: manual, ...rest } = input
    const config = syntheticConfig()
    const request = { ...rest, mode: 'recommended' as const }
    const first = recommendEquipment(request, config)
    const second = recommendEquipment(request, config)
    assert.equal(first.status, 'test', first.reasons.join('; '))
    assert.ok(first.equipment && first.equipment.length > 0)
    assert.deepEqual(first.equipment, second.equipment)
    assert.equal(first.candidatesChecked, second.candidatesChecked)
    assert.ok(first.candidatesChecked > 0 && first.candidatesChecked <= 216)
    requireTest({ ...request, equipment: first.equipment }, config)
    assert.deepEqual(input.equipment, manual)
  })
})
