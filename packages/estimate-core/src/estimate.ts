import type {
  ConfigurationInput, ConfigurationResult, Counts, Equipment, EquipmentSelection, EstimateConfig, EstimateInput, EstimateResult, RecommendationPreflightResult, RecommendationResult, SpaceResult, Tank,
} from './types.ts';
import type { Selected } from './pricing.ts';
import { calculatePricing, utilityCounts } from './pricing.ts';
import { COUNTIES, MANUAL_COUNTIES, RETIRED_MODEL_IDS, normalizeCounty } from './draft.ts';
import { knownSpaceConflicts, prepareSpace, siteEnvelope, validateSpace } from './space.ts';
import type { PreparedSpace } from './space.ts';
import { DECORATIONS, GAS_TYPES, SHAPES, equipmentGaps, hasWash, inList, numeric, textValue, validateConfig, validateConfigurationGeometry } from './validation.ts';

export const MAX_PHYSICAL_EQUIPMENT = 64;
const MAX_SEARCH_ATTEMPTS = 216;
const MAX_RECOMMENDED_QUANTITY = 24;
const ordered = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;

type SiteInput = Omit<EstimateInput, 'equipment'>;
type ConfigurationSiteInput = Omit<ConfigurationInput, 'equipment'>;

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

const invalidConfigurationInput = (input: ConfigurationSiteInput): string | null => {
  if (!input || typeof input !== 'object') return '請填寫店面條件';
  if (!numeric(input.areaPing, 0, 1000, true)) return '請選擇整數實際可使用坪數';
  if (input.areaPing < 20) return '低於 20 實坪，不適用自動估價';
  if (input.areaPing > 100) return '超過 100 實坪，請洽專案評估';
  if (!inList(input.shape, SHAPES)) return '請選擇店面格局比例';
  if (!inList(input.gas, GAS_TYPES)) return '請選擇天然氣或桶裝瓦斯';
  if (input.gas === 'natural' && !inList(input.naturalGasConnection, ['existing', 'unconnected', 'unknown'])) return '請選擇天然氣接管現況';
  if (input.gas === 'lpg' && input.naturalGasConnection !== null) return '桶裝瓦斯不適用天然氣接管選項';
  if (!inList(input.waterTowerLocation, ['indoor', 'outdoor', 'roof'])) return '請選擇水塔位置';
  return null;
};

const invalidSite = (input: SiteInput): string | null => {
  const invalid = invalidConfigurationInput(input);
  if (invalid) return invalid;
  if (!textValue(input.county, 20) || !inList(normalizeCounty(input.county), COUNTIES) || !textValue(input.district, 24)) {
    return '請選擇有效的縣市與行政區';
  }
  if (!inList(input.decoration, DECORATIONS)) return '請選擇裝潢方案';
  if (!inList(input.mode, ['manual', 'recommended'])) return '請選擇設備配置模式';
  return null;
};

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
    if (inList(row.id, RETIRED_MODEL_IDS)) return { selected: [], invalid: '舊版設備 ID 已退役，請重新選擇機型，不會自動替換' };
    const spec = config.equipment.find((item) => item.id === row.id && item.enabled);
    if (!spec) return { selected: [], invalid: '選擇了未知或未啟用的設備' };
    total += row.quantity;
    if (total > MAX_PHYSICAL_EQUIPMENT) return { selected: [], invalid: '設備數量超出初步估價上限，請洽專案評估' };
    seen.add(row.id);
    items.push({ spec, quantity: row.quantity });
  }
  return { selected: items.sort((a, b) => ordered(a.spec.id, b.spec.id)), invalid: null };
};

const resultConfiguration = (
  status: ConfigurationResult['status'],
  reasons: string[],
  suggestions: string[],
  space: SpaceResult | null = null,
  counts: Counts | null = null,
): ConfigurationResult => ({ status, reasons, suggestions, counts, space });

const preflightSelected = (input: ConfigurationInput, config: EstimateConfig, selected: Selected,
  prepared = prepareSpace(input, config)): ConfigurationResult => {
  const { space } = prepared;
  if (!selected.length) return resultConfiguration('invalid', ['請至少選擇一台設備'], ['請增加設備，或返回選擇推薦模式'], space);
  const counts = slotCounts(selected);
  const gasIssues = selected
    .filter(({ spec }) => spec.gas === true && spec.gasTypes !== null && !spec.gasTypes.includes(input.gas))
    .map(({ spec }) => `${spec.model} 不相容於選定氣種`);
  const missingEquipment = selected.flatMap(({ spec }) => {
    const gaps: string[] = [];
    if (!spec.dimensions || spec.serviceClearanceMm === null) gaps.push(`${spec.model} 尺寸或維修清距待確認`);
    if ([spec.power, spec.water, spec.drainage, spec.exhaust, spec.gas].includes(null) || spec.gasTypes === null) {
      gaps.push(`${spec.model} 機電條件與氣種待確認`);
    }
    // Synthetic test settings may exercise the model without claiming manufacturer evidence.
    if (config.status !== 'test' && (spec.verification !== 'verified' || spec.source === null)) {
      gaps.push(`${spec.model} 實機規格待核實`);
    }
    return gaps;
  });
  const tier = waterTowerTier(counts.washingUnits);
  const tank = config.tanks.find((item) => item.tier === tier) ?? null;
  const fit = tank ? validateSpace(input, config, selected, tank, prepared) : null;
  const geometryIssues = fit
    ? (fit.state === 'invalid' ? fit.reasons : [])
    : knownSpaceConflicts(input, config, selected, null, space);
  // Known conflicts take precedence over any other unknown equipment, fixture or price.
  if (gasIssues.length || geometryIssues.length) return resultConfiguration('invalid', [...gasIssues, ...geometryIssues], [
    ...(gasIssues.length ? ['請改選相容氣種的設備，或返回調整氣源'] : []),
    ...(geometryIssues.length ? ['請減少設備數量、改用較小設備或調整格局、坪數；勿省略必要設施或安全清距'] : []),
    '此為目前條件與簡化店面模型的預檢，仍需專業現勘',
  ], space, counts);
  const gaps = [...missingEquipment];
  if (!tank) gaps.push(tier === 'multi' ? '多組水塔規格需人工評估，不自動倍增' : '未能確定水塔容量級距，請調整設備或洽詢');
  if (fit?.state === 'pending') gaps.push(...fit.reasons);
  // Chemical/utility/geometry pending results must not expose a calculated layout as though verified.
  if (gaps.length || fit?.state !== 'ok') return resultConfiguration('pending', [...new Set(gaps.length ? gaps : ['空間配置待確認'])], [
    '可保留目前選擇為草稿；尚不能判定空間、設備相容性或施工可行性',
    '請待實機尺寸、維修清距、能源及必要設施資料核對後重新預檢',
  ], space, counts);
  return resultConfiguration('ready', [], [
    '已通過本次簡化空間與氣種預檢，非現勘、正式報價或施工可行性判定',
  ], fit.space, counts);
};

/** Pure preliminary geometry/energy check. No price, decoration, region, or release gate dependency. */
export const configurationPreflight = (input: ConfigurationInput, config: EstimateConfig): ConfigurationResult => {
  const issue = invalidConfigurationInput(input);
  if (issue) return resultConfiguration('invalid', [issue], ['請返回調整店面或工程條件，或洽人工評估']);
  const space = siteEnvelope(input);
  if (Array.isArray(input.equipment) && input.equipment.length === 0) {
    return resultConfiguration('invalid', ['請至少選擇一台設備'], ['請增加設備，或返回選擇推薦模式'], space);
  }
  const validated = validateConfigurationGeometry(config);
  if (!validated.ok) return resultConfiguration('pending', ['設備與空間設定尚未完成驗證', ...validated.errors.slice(0, 5)], ['請先核對配置設定'], space);
  const selection = selectedEquipment(input.equipment, config);
  if (selection.invalid) return resultConfiguration('invalid', [selection.invalid], ['請調整設備型號與整數數量'], space);
  return preflightSelected(input, config, selection.selected);
};

const applicableRegion = (input: SiteInput, config: EstimateConfig) => {
  const county = normalizeCounty(input.county);
  const region = config.region.find((item) => item.county === county);
  return { manual: MANUAL_COUNTIES.has(county) || region?.manual === true, multiplier: region?.multiplier ?? null };
};

const priceCandidate = (input: EstimateInput, config: EstimateConfig, selected: Selected, multiplier: number | null, preflight = preflightSelected(input, config, selected)) => {
  const { space, counts } = preflight;
  const warnings = ['限一樓、以推估矩形進行初步篩選；不是現勘、正式報價或施工可行性判定'];
  if (input.naturalGasConnection === 'unconnected' || input.naturalGasConnection === 'unknown') {
    warnings.push('外部天然氣接管及特殊增設需專業確認，另計');
  }
  if (input.waterTowerLocation !== 'indoor') warnings.push('水塔不扣室內面積；外部結構、承載、路徑與特殊工程仍待現勘');
  if (counts && counts.washers !== counts.dryers) warnings.push('獨立洗衣槽與烘衣槽未達 1:1；共用槽不會重複計入');
  if (preflight.status !== 'ready') return { result: fail(preflight.status, preflight.reasons, space, counts, warnings), totalCents: null };
  if (config.status === 'draft') return { result: fail('pending', ['正式估價資料待確認，暫不提供價格'], space, counts, warnings), totalCents: null };
  if (multiplier === null) return { result: fail('pending', ['地區施工係數待確認'], space, counts, warnings), totalCents: null };
  const incomplete = selected.flatMap(({ spec }) =>
    equipmentGaps(spec, config.status === 'production').map((gap) => `${spec.model} ${gap}待確認`));
  if (incomplete.length) return { result: fail('pending', incomplete, space, counts, warnings), totalCents: null };
  const tier = waterTowerTier(counts?.washingUnits ?? 0);
  const tank = config.tanks.find((item) => item.tier === tier);
  if (!tank) return { result: fail('pending', ['水塔級距資料待確認'], space, counts, warnings), totalCents: null };
  const cost = calculatePricing(input, config, selected, tank, multiplier);
  if (!cost.range || cost.totalCents === null) return {
    result: fail('pending', cost.reasons, space, counts, warnings), totalCents: null,
  };
  const status = config.status === 'test' ? 'test' : 'ready';
  if (status === 'test') warnings.unshift('內部測試設定，不得作為正式估價或對外公布');
  const result: EstimateResult = { status, reasons: [], warnings, range: cost.range, counts, space };
  return { result, totalCents: cost.totalCents };
};

export const evaluateEstimate = (input: EstimateInput, config: EstimateConfig): EstimateResult => {
  const issue = invalidSite(input);
  if (issue) return fail('invalid', [issue]);
  const space = siteEnvelope(input);
  if (input.mode === 'recommended' && Array.isArray(input.equipment) && input.equipment.length === 0) {
    return fail('pending', ['尚無已驗證推薦設備組合'], space, slotCounts([]));
  }
  // Geometry/energy first: independent even of absent or malformed price configuration.
  const preflight = configurationPreflight(input, config);
  if (preflight.status !== 'ready') return fail(preflight.status, preflight.reasons, preflight.space, preflight.counts, preflight.suggestions);
  if (config.status === 'draft') return fail('pending', ['正式估價資料待確認，暫不提供價格'], preflight.space, preflight.counts, preflight.suggestions);
  const validated = validateConfig(config);
  if (!validated.ok) return fail('pending', ['估價設定尚未完成驗證', ...validated.errors.slice(0, 5)], preflight.space, preflight.counts, preflight.suggestions);
  const selection = selectedEquipment(input.equipment, config);
  if (selection.invalid) return fail('invalid', [selection.invalid], preflight.space);
  const region = applicableRegion(input, config);
  if (region.manual) return fail('pending', ['此地區需要人工交通及工程評估'], preflight.space, preflight.counts, preflight.suggestions);
  return priceCandidate(input, config, selection.selected, region.multiplier, preflight).result;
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

const boundedCandidateInputs = (input: ConfigurationSiteInput, config: EstimateConfig): EquipmentSelection[] => {
  const items = config.equipment.filter((spec) => spec.enabled).sort((a, b) => ordered(a.id, b.id));
  return candidateInputs(prototypes(items), input.areaPing);
};

const checkCandidate = (input: ConfigurationSiteInput, config: EstimateConfig, equipment: EquipmentSelection, prepared: PreparedSpace) => {
  const { selected, invalid } = selectedEquipment(equipment, config);
  const preflight = invalid
    ? resultConfiguration('invalid', [invalid], ['請調整設備型號與數量'])
    : preflightSelected({ ...input, equipment }, config, selected, prepared);
  return { selected, preflight };
};

/** Before selecting decor/price: test for a potential candidate only; never outputs a recommendation. */
export const recommendationPreflight = (input: ConfigurationSiteInput, config: EstimateConfig): RecommendationPreflightResult => {
  const issue = invalidConfigurationInput(input);
  if (issue) return { status: 'invalid', reasons: [issue], suggestions: ['請返回調整店面與工程條件'], candidatesChecked: 0 };
  const geometry = validateConfigurationGeometry(config);
  if (!geometry.ok) return { status: 'pending', reasons: ['設備與空間設定尚未完成驗證', ...geometry.errors.slice(0, 5)], suggestions: ['請先核對配置設定'], candidatesChecked: 0 };
  const selections = boundedCandidateInputs(input, config);
  const prepared = prepareSpace(input, config);
  let pending = false;
  let candidatesChecked = 0;
  for (const equipment of selections) {
    const { preflight } = checkCandidate(input, config, equipment, prepared);
    candidatesChecked += 1;
    if (preflight.status === 'ready') return {
      status: 'ready', reasons: [], suggestions: ['有界初篩找到符合簡化模型的候選；尚未選出正式推薦，不代表現勘、施工可行或有正式價格'], candidatesChecked,
    };
    if (preflight.status === 'pending') {
      pending = true;
      // Missing site-wide fixture information cannot yield a ready layout for any candidate.
      // Still exhaust known-invalid candidates until a non-invalid result is found.
      if (prepared.boxes === null) break;
    }
  }
  if (pending || selections.length === 0) return {
    status: 'pending', reasons: ['設備規格或必要設施待確認，暫不能建立已核實的推薦'], suggestions: ['可保留推薦模式為草稿；待規格齊全再預檢'], candidatesChecked,
  };
  return {
    status: 'invalid', reasons: ['有界初篩所有檢查的候選皆與目前空間或氣種條件衝突'], suggestions: ['請調整格局、坪數、氣源或改為手選設備；需專業現勘'], candidatesChecked,
  };
};

const recommendationFailure = (
  status: 'invalid' | 'pending', reasons: string[], candidatesChecked = 0,
): RecommendationResult => ({ status, reasons, equipment: null, candidatesChecked });

export const recommendEquipment = (input: SiteInput, config: EstimateConfig): RecommendationResult => {
  const invalid = invalidSite(input);
  if (invalid) return recommendationFailure('invalid', [invalid]);
  const geometry = validateConfigurationGeometry(config);
  if (!geometry.ok) return recommendationFailure('pending', ['設備與空間設定尚未完成驗證', ...geometry.errors.slice(0, 5)]);
  const checked = validateConfig(config);
  const region = checked.ok ? applicableRegion(input, config) : null;
  const selections = boundedCandidateInputs(input, config);
  const prepared = prepareSpace(input, config);
  const passed: { selection: EquipmentSelection; total: number; partial: number }[] = [];
  let pending = false;
  let candidatesChecked = 0;
  // Use weights only for a validated configuration; invalid/unavailable prices cannot affect the initial model.
  const w = checked.ok ? config.recommendation : null;
  for (const equipment of selections) {
    const { selected, preflight } = checkCandidate(input, config, equipment, prepared);
    candidatesChecked += 1;
    const candidate: EstimateInput = { ...input, equipment };
    if (preflight.status === 'invalid') continue;
    if (!checked.ok || !w || !region || region.manual || region.multiplier === null || config.status === 'draft' || prepared.boxes === null) {
      // A common blocker makes every candidate unpriceable; one non-invalid candidate is
      // enough to distinguish pending from an exhausted set of known-invalid candidates.
      pending = true;
      break;
    }
    if (preflight.status === 'pending') {
      pending = true;
      continue;
    }
    const tested = priceCandidate(candidate, config, selected, region.multiplier, preflight);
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
  if (!passed.length || !w) {
    if (region?.manual && pending) return recommendationFailure('pending', ['此地區需要人工交通及工程評估'], candidatesChecked);
    return recommendationFailure(pending || selections.length === 0 ? 'pending' : 'invalid', [
      pending || selections.length === 0 ? '設備、必要設施或計價條件未齊，無法提供已驗證推薦' : '有界初篩未找到可保留必要空間的配置，請調整設備、格局或坪數',
    ], candidatesChecked);
  }
  const min = Math.min(...passed.map((p) => p.total));
  const max = Math.max(...passed.map((p) => p.total));
  const score = (p: typeof passed[number]): number => p.partial + w.cost * ((max === min) ? 1 : (max - p.total) / (max - min));
  // Fixed lexical tie-break after rounding avoids unstable floating point score ties.
  passed.sort((a, b) => Math.round(score(b) * 1e6) - Math.round(score(a) * 1e6) ||
    a.total - b.total || ordered(key(a.selection), key(b.selection)));
  return { status: config.status === 'test' ? 'test' : 'ready', reasons: [], equipment: passed[0].selection, candidatesChecked };
};
