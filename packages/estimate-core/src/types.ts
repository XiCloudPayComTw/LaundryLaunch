export type Shape = '1:1' | '1:1.5' | '1:2' | '1:3';
export type Gas = 'natural' | 'lpg';
export type WaterTowerLocation = 'indoor' | 'outdoor' | 'roof';
export type Decoration = 'A' | 'B' | 'C';
export type EquipmentKind = 'washer' | 'dryer' | 'stackDryer' | 'washerDryer' | 'stackWasherDryer';
export type EquipmentSelection = { id: string; quantity: number }[];
export type WorkflowStatus = 'pending' | 'invalid' | 'ready' | 'test';
export type Utility = 'electricity' | 'water' | 'drainage' | 'exhaust' | 'gas';

export interface EstimateInput {
  county: string;
  district: string;
  areaPing: number;
  shape: Shape;
  gas: Gas;
  naturalGasConnection: 'existing' | 'unconnected' | 'unknown' | null;
  waterTowerLocation: WaterTowerLocation;
  decoration: Decoration;
  equipment: EquipmentSelection;
  mode: 'manual' | 'recommended';
}

export interface Dimensions {
  widthMm: number;
  depthMm: number;
  heightMm: number;
}

export interface Footprint {
  widthMm: number;
  depthMm: number;
}

/** Amounts are integer NTD. An explicit 0 is different from an unknown null. */
export interface Money {
  amount: number;
  taxIncluded: boolean;
}

export interface Equipment {
  id: string;
  model: string;
  brand: string;
  kind: EquipmentKind;
  enabled: boolean;
  verification: 'pending' | 'verified';
  source: string | null;
  dimensions: Dimensions | null;
  washKg: number | null;
  dryKg: number | null;
  serviceClearanceMm: number | null;
  power: boolean | null;
  water: boolean | null;
  drainage: boolean | null;
  exhaust: boolean | null;
  gas: boolean | null;
  gasTypes: Gas[] | null;
  price: Money | null;
  photo: string | null;
  photoVerified: boolean;
}

export interface WorkRate {
  basic: number;
  perUnit: number;
  perPing: number;
  minimum: number;
  /** Fraction of the amount eligible for the regional labor/transport adjustment. */
  regionalShare: number;
  taxIncluded: boolean;
}

export type FixtureKind = 'table' | 'basketStorage' | 'cameras' | 'kiosk' | 'mobilePayment' | 'detergent';
export interface Fixture {
  kind: FixtureKind;
  /** A digital-only mobile payment has no separate physical footprint. */
  footprint: Footprint | null;
  price: Money | null;
  quantity: number | null;
}

export interface Tank {
  tier: 1000 | 2000 | 3000 | 5000 | 'multi';
  /** Include required clearances, pumps/attachments and dedicated access. */
  footprint: Footprint | null;
  price: Money | null;
}

export interface Region {
  county: string;
  manual: boolean;
  multiplier: number | null;
}

export interface SpaceRules {
  serviceMm: number;
  serviceDoorMm: number;
  singleAisleMm: number;
  doubleAisleMm: number;
  equipmentGapMm: number;
  islandAisleMm: number;
  islandEndClearanceMm: number | null;
}

export interface RecommendationWeights {
  balance: number;
  diversity: number;
  service: number;
  utilization: number;
  cost: number;
  utilities: number;
}

export interface EstimateConfig {
  schemaVersion: 1;
  configVersion: string;
  updatedAt: string;
  status: 'draft' | 'test' | 'production';
  /** Company attestations; not inferred from presence of values. */
  release: { approved: boolean; calibrated: boolean };
  equipment: Equipment[];
  pricing: {
    transport: WorkRate | null;
    utilities: Record<Utility, WorkRate | null>;
    signage: Money | null;
    taxRate: number | null;
  };
  spaceRules: SpaceRules;
  recommendation: RecommendationWeights;
  decoration: Record<Decoration, WorkRate | null>;
  region: Region[];
  fixtures: Fixture[];
  tanks: Tank[];
  brand: { name: string | null; logo: string | null; approved: boolean };
  contact: { lineUrl: string | null; telephone: string | null; approved: boolean };
}

export interface ValidationResult { ok: boolean; errors: string[] }

export interface Counts {
  physical: number;
  washers: number;
  dryers: number;
  shared: number;
  washingUnits: number;
}

export interface SpaceResult {
  nominalM2: number;
  usableM2: number;
  shortMm: number;
  longMm: number;
  layout: 'single' | 'double' | null;
  occupiedM2: number | null;
}

export type ConfigurationInput = Pick<EstimateInput, 'areaPing' | 'shape' | 'gas' | 'naturalGasConnection' | 'waterTowerLocation' | 'equipment'>;
export interface ConfigurationResult {
  /** Ready means only that the simplified initial model passed; site feasibility is unverified. */
  status: 'pending' | 'invalid' | 'ready';
  reasons: string[];
  suggestions: string[];
  counts: Counts | null;
  space: SpaceResult | null;
}

export interface RecommendationPreflightResult {
  status: ConfigurationResult['status'];
  reasons: string[];
  suggestions: string[];
  candidatesChecked: number;
}

export interface Range { min: number; max: number }
export interface EstimateResult {
  status: WorkflowStatus;
  reasons: string[];
  warnings: string[];
  range: Range | null;
  counts: Counts | null;
  space: SpaceResult | null;
}
export interface RecommendationResult {
  status: WorkflowStatus;
  reasons: string[];
  equipment: EquipmentSelection | null;
  candidatesChecked: number;
}
