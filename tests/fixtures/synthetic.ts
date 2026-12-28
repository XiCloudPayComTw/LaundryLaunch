import {
  draftConfig,
  type Equipment,
  type EstimateConfig,
  type EstimateInput,
  type WorkRate,
} from '@laundrylaunch/estimate-core'

/** 人工合成測試配置；不是產品、設備規格、報價或發布資料。 */
export const SYNTHETIC_MARKER = 'LAUNDRYLAUNCH_SYNTHETIC_TEST_ONLY'

export const workRate = (
  basic: number,
  perUnit: number,
  perPing: number,
  minimum: number,
  regionalShare = 0,
  taxIncluded = true,
): WorkRate => ({ basic, perUnit, perPing, minimum, regionalShare, taxIncluded })

const machine = (
  template: Equipment,
  props: Partial<Equipment>,
): Equipment => ({
  ...template,
  model: `${SYNTHETIC_MARKER}-${template.id}`,
  brand: '純合成測試',
  verification: 'pending',
  source: `https://example.invalid/${SYNTHETIC_MARKER}`,
  dimensions: { widthMm: 650, depthMm: 790, heightMm: 990 },
  serviceClearanceMm: 760,
  power: true, water: false, drainage: false, exhaust: false, gas: false,
  gasTypes: [],
  photo: null,
  photoVerified: false,
  ...props,
})

export const syntheticConfig = (): EstimateConfig => {
  const c = structuredClone(draftConfig)
  c.status = 'test'
  c.configVersion = 'fixture-qa-001'
  c.equipment = c.equipment
    .filter(({ id }) => ['EQ-HCT020', 'EQ-006', 'EQ-007'].includes(id))
    .map((item) => {
      if (item.id === 'EQ-HCT020') {
        return machine(item, {
          washKg: 10, dryKg: null, water: true, drainage: true,
          price: { amount: 91_000, taxIncluded: false },
        })
      }
      if (item.id === 'EQ-006') {
        return machine(item, {
          dimensions: { widthMm: 710, depthMm: 850, heightMm: 1_900 },
          washKg: null, dryKg: 16, gas: true, gasTypes: ['lpg'], exhaust: true,
          price: { amount: 109_000, taxIncluded: true },
        })
      }
      return machine(item, {
        washKg: 14, dryKg: 11, water: true, drainage: true, exhaust: true,
        price: { amount: 125_000, taxIncluded: false },
      })
    })
  c.pricing = {
    transport: workRate(4_000, 1_900, 0, 0, 1, false),
    utilities: {
      electricity: workRate(3_500, 3_200, 310, 0, 0.4, false),
      water: workRate(9_200, 3_600, 270, 0, 0.5, true),
      drainage: workRate(10_200, 4_200, 290, 0, 0.6, true),
      exhaust: workRate(4_000, 2_100, 420, 0, 0.3, false),
      gas: workRate(5_100, 1_000, 350, 0, 0.3, false),
    },
    signage: { amount: 17_000, taxIncluded: true },
    taxRate: 0.05,
  }
  c.spaceRules.islandEndClearanceMm = 750
  c.decoration = {
    A: workRate(21_000, 0, 3_700, 0, 0.35, false),
    B: workRate(31_000, 0, 5_000, 0, 0.45, false),
    C: workRate(41_000, 0, 7_000, 0, 0.55, true),
  }
  c.region = c.region.map((r) => ({ ...r, multiplier: r.manual ? null : 1 }))
  c.fixtures = c.fixtures.map((fixture) => ({
    ...fixture,
    quantity: 1,
    price: { amount: fixture.kind === 'table' ? 12_100 : 5_700, taxIncluded: true },
    footprint: fixture.kind === 'table'
      ? { widthMm: 1_400, depthMm: 900 }
      : fixture.kind === 'mobilePayment' ? null : { widthMm: 300, depthMm: 330 },
  }))
  c.tanks = c.tanks.map((tank) => ({
    ...tank,
    footprint: { widthMm: 900, depthMm: 900 },
    price: { amount: 19_000, taxIncluded: false },
  }))
  return c
}

export const syntheticInput = (): EstimateInput => ({
  county: '臺中市', district: '西屯區', areaPing: 31, shape: '1:1.5',
  gas: 'lpg', naturalGasConnection: null, waterTowerLocation: 'indoor',
  decoration: 'B', mode: 'manual',
  equipment: [
    { id: 'EQ-HCT020', quantity: 2 },
    { id: 'EQ-006', quantity: 1 },
    { id: 'EQ-007', quantity: 1 },
  ],
})
