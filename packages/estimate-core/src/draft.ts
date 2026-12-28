import type { Equipment, EquipmentKind, EstimateConfig, Region } from './types.ts';

export const COUNTIES = [
  '臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '臺中市',
  '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣',
  '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣',
] as const;
export const normalizeCounty = (name: string): string => name.trim().replaceAll('台', '臺');
export const MANUAL_COUNTIES = new Set<string>(['澎湖縣', '金門縣', '連江縣']);

const equipment = (id: string, model: string, brand: string, kind: EquipmentKind): Equipment => ({
  id, model, brand, kind, enabled: true, verification: 'pending', source: null,
  dimensions: null, washKg: null, dryKg: null, serviceClearanceMm: null,
  power: null, water: null, drainage: null, exhaust: null, gas: null, gasTypes: null,
  price: null, photo: null, photoVerified: false,
});

const region: Region[] = COUNTIES.map((county) => ({ county, manual: MANUAL_COUNTIES.has(county), multiplier: null }));

export const draftConfig: EstimateConfig = {
  schemaVersion: 1, configVersion: 'draft-2026-12-28.1', updatedAt: '2026-12-28',
  status: 'draft', release: { approved: false, calibrated: false },
  equipment: [
    equipment('EQ-001', 'HCG020', '優淨', 'washer'),
    equipment('EQ-002', 'HCG030', '優淨', 'washer'),
    equipment('EQ-003', 'HCG040', '優淨', 'washer'),
    equipment('EQ-004', 'HST030', 'Huebsch', 'dryer'),
    equipment('EQ-005', 'HST050', 'Huebsch', 'dryer'),
    equipment('EQ-006', 'HTT30', 'Huebsch', 'stackDryer'),
    equipment('EQ-007', 'WD6-11', 'Electrolux Professional', 'washerDryer'),
    equipment('EQ-008', 'WD6-18', 'Electrolux Professional', 'washerDryer'),
  ],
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
