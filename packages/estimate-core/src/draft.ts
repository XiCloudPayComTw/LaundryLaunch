import type { Equipment, EquipmentKind, EstimateConfig, Region } from './types.ts';

export const COUNTIES = [
  '臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市',
  '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣',
  '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣',
] as const;
export const normalizeCounty = (name: string): string => name.trim().replaceAll('台', '臺');
export const MANUAL_COUNTIES = new Set<string>(['澎湖縣', '金門縣', '連江縣']);

/** Discontinued B-list identities are not aliases for the adopted A-list machines. */
export const RETIRED_MODEL_IDS = ['EQ-001', 'EQ-002', 'EQ-003', 'EQ-004', 'EQ-005'] as const;
export const RETIRED_MODEL_NAMES = ['HCG020', 'HCG030', 'HCG040', 'HST030', 'HST050'] as const;

/** Adopted display models and candidate classifications only; no local specs have been verified. */
export const INITIAL_EQUIPMENT_CATALOG = [
  { id: 'EQ-HCT020', model: 'HCT020', brand: '優淨', kind: 'washer' },
  { id: 'EQ-HCT030', model: 'HCT030', brand: '優淨', kind: 'washer' },
  { id: 'EQ-HCT040', model: 'HCT040', brand: '優淨', kind: 'washer' },
  { id: 'EQ-HSG030', model: 'HSG030', brand: 'Huebsch', kind: 'stackWasherDryer' },
  { id: 'EQ-HSG050', model: 'HSG050', brand: 'Huebsch', kind: 'stackWasherDryer' },
  { id: 'EQ-006', model: 'HTT30', brand: 'Huebsch', kind: 'stackDryer' },
  { id: 'EQ-007', model: 'WD6-11', brand: 'Electrolux Professional', kind: 'washerDryer' },
  { id: 'EQ-008', model: 'WD6-18', brand: 'Electrolux Professional', kind: 'washerDryer' },
] as const satisfies readonly Pick<Equipment, 'id' | 'model' | 'brand' | 'kind'>[];

const equipment = (id: string, model: string, brand: string, kind: EquipmentKind): Equipment => ({
  id, model, brand, kind, enabled: true, verification: 'pending', source: null,
  dimensions: null, washKg: null, dryKg: null, serviceClearanceMm: null,
  power: null, water: null, drainage: null, exhaust: null, gas: null, gasTypes: null,
  price: null, photo: null, photoVerified: false,
});

const region: Region[] = COUNTIES.map((county) => ({ county, manual: MANUAL_COUNTIES.has(county), multiplier: null }));

export const draftConfig: EstimateConfig = {
  schemaVersion: 1, configVersion: 'draft-2026-12-28.3', updatedAt: '2026-12-28',
  status: 'draft', release: { approved: false, calibrated: false },
  equipment: INITIAL_EQUIPMENT_CATALOG.map(({ id, model, brand, kind }) => equipment(id, model, brand, kind)),
  pricing: {
    transport: null, utilities: { electricity: null, water: null, drainage: null, exhaust: null, gas: null },
    signage: null, taxRate: null,
  },
  spaceRules: {
    serviceMm: 750, serviceDoorMm: 750, singleAisleMm: 1100,
    doubleAisleMm: 1450, equipmentGapMm: 20, islandAisleMm: 1100, islandEndClearanceMm: null,
  },
  recommendation: { balance: 25, diversity: 20, service: 20, utilization: 15, cost: 15, utilities: 5 },
  decoration: { A: null, B: null, C: null },
  region,
  fixtures: [
    { kind: 'table', footprint: null, price: null, quantity: null },
    { kind: 'basketStorage', footprint: null, price: null, quantity: null },
    { kind: 'cameras', footprint: null, price: null, quantity: null },
    { kind: 'kiosk', footprint: null, price: null, quantity: null },
    { kind: 'mobilePayment', footprint: null, price: null, quantity: null },
    { kind: 'detergent', footprint: null, price: null, quantity: null },
  ],
  tanks: [
    { tier: 1000, footprint: null, price: null }, { tier: 2000, footprint: null, price: null },
    { tier: 3000, footprint: null, price: null }, { tier: 5000, footprint: null, price: null },
    { tier: 'multi', footprint: null, price: null },
  ],
  brand: { name: null, logo: null, approved: false },
  contact: { lineUrl: null, telephone: null, approved: false },
};
