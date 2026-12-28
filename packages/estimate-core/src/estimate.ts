import type {
  Counts, Equipment, EquipmentSelection, EstimateConfig, EstimateInput, EstimateResult, RecommendationResult, SpaceResult, Tank,
} from './types.ts';
import type { Selected } from './pricing.ts';
import { calculatePricing, utilityCounts } from './pricing.ts';
import { COUNTIES, MANUAL_COUNTIES, normalizeCounty } from './draft.ts';
import { siteEnvelope, validateSpace } from './space.ts';
import { DECORATIONS, GAS_TYPES, SHAPES, equipmentGaps, hasWash, inList, numeric, textValue, validateConfig } from './validation.ts';

export const MAX_PHYSICAL_EQUIPMENT = 64;
const MAX_SEARCH_ATTEMPTS = 216;
const MAX_RECOMMENDED_QUANTITY = 24;
const ordered = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;

type SiteInput = Omit<EstimateInput, 'equipment'>;

export const waterTowerTier = (washingUnits: number): Tank['tier'] | null =>
  !Number.isInteger(washingUnits) || washingUnits < 1 ? null :
    washingUnits <= 3 ? 1000 : washingUnits <= 5 ? 2000 : washingUnits <= 10 ? 3000 : washingUnits <= 16 ? 5000 : 'multi';

export const slotCounts = (selected: Selected): Counts => {
  const out: Counts = { physical: 0, washers: 0, dryers: 0, shared: 0, washingUnits: 0 };
  for (const { spec, quantity } of selected) {
    out.physical += quantity;
    if (hasWash(spec.kind)) out.washingUnits += quantity;
    if (spec.kind === 'washer' || spec.kind === 'stackWasherDryer') out.washers += quantity;
    if (spec.kind === 'dryer' || spec.kind === 'stackWasherDryer') out.dryers += quantity;
    if (spec.kind === 'stackDryer') out.dryers += 2 * quantity;
    if (spec.kind === 'washerDryer') out.shared += quantity;
  }
  return out;
};

const invalidSite = (input: SiteInput): string | null => {
  if (!input || typeof input !== 'object') return '請填寫店面條件';
  if (!numeric(input.areaPing, 0, 1000)) return '請填寫實際可使用坪數';
  if (input.areaPing < 20) return '低於 20 實坪，不適用自動估價';
  if (input.areaPing > 100) return '超過 100 實坪，請洽專案評估';
  if (!textValue(input.county, 20) || !inList(normalizeCounty(input.county), COUNTIES) || !textValue(input.district, 24)) {
    return '請選擇有效的縣市與行政區';
  }
  if (!inList(input.shape, SHAPES)) return '請選擇店面格局比例';
  if (!inList(input.gas, GAS_TYPES)) return '請選擇天然氣或桶裝瓦斯';
  if (input.gas === 'natural' && !inList(input.naturalGasConnection, ['existing', 'unconnected', 'unknown'])) return '請選擇天然氣接管現況';
  if (input.gas === 'lpg' && input.naturalGasConnection !== null) return '桶裝瓦斯不適用天然氣接管選項';
  if (!inList(input.waterTowerLocation, ['indoor', 'outdoor', 'roof'])) return '請選擇水塔位置';
  if (!inList(input.decoration, DECORATIONS)) return '請選擇裝潢方案';
  if (!inList(input.mode, ['manual', 'recommended'])) return '請選擇設備配置模式';
  return null;
};

const gasCompatible = (spec: Equipment, gas: EstimateInput['gas']): boolean =>
  spec.gas === false || (spec.gas === true && spec.gasTypes?.includes(gas) === true);

const fail = (
  status: 'pending' | 'invalid',
  reasons: string[],
  space: SpaceResult | null = null,
  counts: Counts | null = null,
  warnings: string[] = [],
): EstimateResult => ({ status, reasons, warnings, range: null, counts, space });

const selectedEquipment = (equipment: EquipmentSelection, config: EstimateConfig): { selected: Selected; invalid: string | null } => {
  if (!Array.isArray(equipment) || equipment.length > 32) return { selected: [], invalid: '設備清單格式不正確或項目過多' };
  const items: Selected = [];
  const seen = new Set<string>();
  let total = 0;
  for (const row of equipment) {
    if (!row || typeof row !== 'object' || typeof row.id !== 'string' || seen.has(row.id) ||
      !numeric(row.quantity, 1, MAX_PHYSICAL_EQUIPMENT, true)) return { selected: [], invalid: '設備項目重複或數量非有效正整數' };
    const spec = config.equipment.find((item) => item.id === row.id && item.enabled);
    if (!spec) return { selected: [], invalid: '選擇了未知或未啟用的設備' };
    total += row.quantity;
    if (total > MAX_PHYSICAL_EQUIPMENT) return { selected: [], invalid: '設備數量超出初步估價上限，請洽專案評估' };
    seen.add(row.id);
    items.push({ spec, quantity: row.quantity });
  }
  return { selected: items.sort((a, b) => ordered(a.spec.id, b.spec.id)), invalid: null };
};

const applicableRegion = (input: SiteInput, config: EstimateConfig) => {
  const county = normalizeCounty(input.county);
  const region = config.region.find((item) => item.county === county);
  return { manual: MANUAL_COUNTIES.has(county) || region?.manual === true, multiplier: region?.multiplier ?? null };
};

const priceCandidate = (input: EstimateInput, config: EstimateConfig, selected: Selected, multiplier: number) => {
  const space = siteEnvelope(input);
  const counts = slotCounts(selected);
  const warnings = ['限一樓、以推估矩形進行初步篩選；不是現勘、正式報價或施工可行性判定'];
  if (input.naturalGasConnection === 'unconnected' || input.naturalGasConnection === 'unknown') {
    warnings.push('外部天然氣接管及特殊增設需專業確認，另計');
  }
  if (input.waterTowerLocation !== 'indoor') warnings.push('水塔不扣室內面積；外部結構、承載、路徑與特殊工程仍待現勘');
  if (counts.washers !== counts.dryers) warnings.push('獨立洗衣槽與烘衣槽未達 1:1；共用槽不會重複計入');
  const incomplete = selected.flatMap(({ spec }) =>
    equipmentGaps(spec, config.status === 'production').map((gap) => `${spec.model} ${gap}待確認`));
  if (incomplete.length) return { result: fail('pending', incomplete, space, counts, warnings), totalCents: null };
  const incompatible = selected.filter(({ spec }) => !gasCompatible(spec, input.gas));
  if (incompatible.length) return {
    result: fail('invalid', incompatible.map(({ spec }) => `${spec.model} 不相容於選定氣種`), space, counts, warnings),
    totalCents: null,
  };
  const tier = waterTowerTier(counts.washingUnits);
  const tank = config.tanks.find((item) => item.tier === tier);
  if (!tier || !tank || (tier === 'multi' && (!tank.footprint || !tank.price))) return {
    result: fail('pending', [tier === 'multi' ? '多組水塔規格需人工評估，不自動倍增' : '未能確定水塔容量級距，請調整設備或洽詢'], space, counts, warnings),
    totalCents: null,
  };
  const fit = validateSpace(input, config, selected, tank);
  if (fit.state !== 'ok') return { result: fail(fit.state, fit.reasons, fit.space, counts, warnings), totalCents: null };
  const cost = calculatePricing(input, config, selected, tank, multiplier);
  if (!cost.range || cost.totalCents === null) return {
    result: fail('pending', cost.reasons, fit.space, counts, warnings), totalCents: null,
  };
  const status = config.status === 'test' ? 'test' : 'ready';
  if (status === 'test') warnings.unshift('內部測試設定，不得作為正式估價或對外公布');
  const result: EstimateResult = { status, reasons: [], warnings, range: cost.range, counts, space: fit.space };
  return { result, totalCents: cost.totalCents };
};

export const evaluateEstimate = (input: EstimateInput, config: EstimateConfig): EstimateResult => {
  const issue = invalidSite(input);
  if (issue) return fail('invalid', [issue]);
  const space = siteEnvelope(input);
  const validated = validateConfig(config);
  if (!validated.ok) return fail('pending', ['估價設定尚未完成驗證', ...validated.errors.slice(0, 5)], space);
  const selection = selectedEquipment(input.equipment, config);
  if (selection.invalid) return fail('invalid', [selection.invalid], space);
  if (selection.selected.length === 0 && input.mode === 'manual') return fail('invalid', ['請至少選擇一台設備'], space);
  const counts = slotCounts(selection.selected);
  const region = applicableRegion(input, config);
  if (region.manual) return fail('pending', ['此地區需要人工交通及工程評估'], space, counts);
  if (config.status === 'draft') return fail('pending', ['設備規格與正式估價資料待確認，暫不提供價格'], space, counts);
  if (region.multiplier === null) return fail('pending', ['地區施工係數待確認'], space, counts);
  if (!selection.selected.length) return fail('pending', ['尚無已驗證推薦設備組合'], space, counts);
  return priceCandidate(input, config, selection.selected, region.multiplier).result;
};

const normalizedSelection = (lines: EquipmentSelection): EquipmentSelection => {
  const quantities = new Map<string, number>();
  for (const { id, quantity } of lines) quantities.set(id, (quantities.get(id) ?? 0) + quantity);
  return [...quantities].sort(([a], [b]) => ordered(a, b)).map(([id, quantity]) => ({ id, quantity }));
};

const key = (lines: EquipmentSelection): string => lines.map(({ id, quantity }) => `${id}:${quantity}`).join('|');

interface Prototype { build: (units: number) => EquipmentSelection; id: string }

const prototypes = (items: Equipment[]): Prototype[] => {
  const simple = items.filter((spec) => spec.kind === 'washerDryer' || spec.kind === 'stackWasherDryer');
  const washers = items.filter((spec) => spec.kind === 'washer').slice(0, 6);
  const dryers = items.filter((spec) => spec.kind === 'dryer' || spec.kind === 'stackDryer').slice(0, 6);
  const out: Prototype[] = simple.slice(0, 8).map((spec) => ({
    id: spec.id, build: (units) => [{ id: spec.id, quantity: units }],
  }));
  if (simple.length >= 2) out.push({
    id: 'shared-mix', build: (units) => [
      { id: simple[0].id, quantity: Math.ceil(units / 2) },
      { id: simple[1].id, quantity: Math.floor(units / 2) },
    ].filter((row) => row.quantity > 0),
  });
  const dryQuantity = (spec: Equipment, wash: number): number => Math.ceil(wash / (spec.kind === 'stackDryer' ? 2 : 1));
  for (const w of washers) for (const d of dryers) out.push({
    id: w.id + '/' + d.id, build: (n) => [{ id: w.id, quantity: n }, { id: d.id, quantity: dryQuantity(d, n) }],
  });
  if (washers.length >= 2) for (const d of dryers.slice(0, 4)) out.push({
    id: 'washer-mix/' + d.id,
    build: (n) => [
      { id: washers[0].id, quantity: Math.ceil(n / 2) }, { id: washers[1].id, quantity: Math.floor(n / 2) },
      { id: d.id, quantity: dryQuantity(d, n) },
    ].filter((row) => row.quantity > 0),
  });
  return out.sort((a, b) => ordered(a.id, b.id));
};

const candidateInputs = (patterns: Prototype[], ping: number): EquipmentSelection[] => {
  const options: EquipmentSelection[] = [];
  const seen = new Set<string>();
  const target = Math.min(MAX_RECOMMENDED_QUANTITY, Math.max(2, Math.floor(ping / 4)));
  const levels = [...new Set([2, target, 4, 1, 6, 3, 8, Math.ceil(target / 2), 5, 10, 12, 16, 18, 24])]
    .filter((n) => n <= Math.min(MAX_RECOMMENDED_QUANTITY, Math.max(6, Math.floor(ping / 2))));
  for (const n of levels) for (const pattern of patterns) {
    const selection = normalizedSelection(pattern.build(n));
    const signature = key(selection);
    if (seen.has(signature)) continue;
    seen.add(signature);
    if (selection.reduce((sum, line) => sum + line.quantity, 0) > MAX_PHYSICAL_EQUIPMENT) continue;
    options.push(selection);
    if (options.length >= MAX_SEARCH_ATTEMPTS) return options;
  }
  return options;
};

const recommendationFailure = (
  status: 'invalid' | 'pending', reasons: string[], candidatesChecked = 0,
): RecommendationResult => ({ status, reasons, equipment: null, candidatesChecked });

export const recommendEquipment = (input: SiteInput, config: EstimateConfig): RecommendationResult => {
  const invalid = invalidSite(input);
  if (invalid) return recommendationFailure('invalid', [invalid]);
  const checked = validateConfig(config);
  if (!checked.ok) return recommendationFailure('pending', ['估價設定尚未完成驗證', ...checked.errors.slice(0, 5)]);
  const region = applicableRegion(input, config);
  if (region.manual) return recommendationFailure('pending', ['此地區需要人工交通及工程評估']);
  if (config.status === 'draft' || region.multiplier === null) return recommendationFailure('pending', ['正式設備規格或地區估價資料待確認，暫不猜測推薦組合']);
  const items = config.equipment.filter((spec) => spec.enabled &&
    equipmentGaps(spec, config.status === 'production').length === 0 && gasCompatible(spec, input.gas))
    .sort((a, b) => ordered(a.id, b.id));
  const selections = candidateInputs(prototypes(items), input.areaPing);
  const passed: { selection: EquipmentSelection; total: number; partial: number }[] = [];
  let pending = false;
  const w = config.recommendation;
  for (const equipment of selections) {
    const { selected } = selectedEquipment(equipment, config);
    const tested = priceCandidate({ ...input, equipment }, config, selected, region.multiplier);
    const { status, counts, space } = tested.result;
    if (status === 'pending') pending = true;
    if ((status !== 'ready' && status !== 'test') || !counts || !space || space.occupiedM2 === null || tested.totalCents === null) continue;
    const effectiveWash = counts.washers + counts.shared * 0.5;
    const effectiveDry = counts.dryers + counts.shared * 0.5;
    const balance = Math.min(effectiveWash, effectiveDry) / Math.max(effectiveWash, effectiveDry, 1);
    const capacities = new Set(selected.flatMap(({ spec }) => [
      ...(spec.washKg === null ? [] : [`w${spec.washKg}`]), ...(spec.dryKg === null ? [] : [`d${spec.dryKg}`]),
    ]));
    const diversity = Math.min(1, capacities.size / 4);
    const service = Math.min(1, (counts.washers + counts.dryers + counts.shared) / Math.max(4, input.areaPing * 0.35));
    const utilization = Math.min(1, space.occupiedM2 / space.usableM2 / 0.7);
    const utility = utilityCounts(selected);
    const utilities = 1 - (Object.values(utility).filter((count) => count > 0).length / 5) * 0.5;
    const partial = balance * w.balance + diversity * w.diversity + service * w.service + utilization * w.utilization + utilities * w.utilities;
    passed.push({ selection: equipment, total: tested.totalCents, partial });
  }
  if (!passed.length) {
    return recommendationFailure(pending || selections.length === 0 ? 'pending' : 'invalid', [
      pending || selections.length === 0 ? '設備、必要設施或計價條件未齊，無法提供已驗證推薦' : '有界初篩未找到可保留必要空間的配置，請調整設備、格局或坪數',
    ], selections.length);
  }
  const min = Math.min(...passed.map((p) => p.total));
  const max = Math.max(...passed.map((p) => p.total));
  const score = (p: typeof passed[number]): number => p.partial + w.cost * ((max === min) ? 1 : (max - p.total) / (max - min));
  // Fixed lexical tie-break after rounding avoids unstable floating point score ties.
  passed.sort((a, b) => Math.round(score(b) * 1e6) - Math.round(score(a) * 1e6) ||
    a.total - b.total || ordered(key(a.selection), key(b.selection)));
  return { status: config.status === 'test' ? 'test' : 'ready', reasons: [], equipment: passed[0].selection, candidatesChecked: selections.length };
};
