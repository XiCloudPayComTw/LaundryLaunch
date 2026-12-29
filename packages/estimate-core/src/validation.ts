import { COUNTIES, MANUAL_COUNTIES, RETIRED_MODEL_IDS, RETIRED_MODEL_NAMES, normalizeCounty } from './draft.ts';
import type { EquipmentKind, EstimateConfig, FixtureKind, Utility, ValidationResult } from './types.ts';

export const UTILITY_KEYS = ['electricity', 'water', 'drainage', 'exhaust', 'gas'] as const satisfies readonly Utility[];
export const FIXTURE_KEYS = ['table', 'basketStorage', 'cameras', 'kiosk', 'mobilePayment', 'detergent'] as const satisfies readonly FixtureKind[];
export const TANK_KEYS = [1000, 2000, 3000, 5000, 'multi'] as const;
export const SHAPES = ['1:1', '1:1.5', '1:2', '1:3'] as const;
export const GAS_TYPES = ['natural', 'lpg'] as const;
export const DECORATIONS = ['A', 'B', 'C'] as const;
const KIND = ['washer', 'dryer', 'stackDryer', 'washerDryer', 'stackWasherDryer'] as const;
const WEIGHT_KEYS = ['balance', 'diversity', 'service', 'utilization', 'cost', 'utilities'] as const;

const MAX_CONFIG_ERRORS = 96;
const MAX_MONEY = 100_000_000;
const normalizedModelName = (name: string): string => name.normalize('NFKC').toUpperCase().replace(/[\s_\-‐‑–—]+/gu, '');

export const hasWash = (kind: EquipmentKind): boolean =>
  kind === 'washer' || kind === 'washerDryer' || kind === 'stackWasherDryer';
export const hasDry = (kind: EquipmentKind): boolean => kind !== 'washer';

export const inList = <T>(value: unknown, options: readonly T[]): value is T =>
  options.some((option) => Object.is(value, option));
export const numeric = (value: unknown, min: number, max: number, integer = false): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value));
export const textValue = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max && !Array.from(value).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);
const bool = (value: unknown): value is boolean => typeof value === 'boolean';
const nullable = <T>(check: (value: unknown) => value is T) => (value: unknown): value is T | null => value === null || check(value);
const output = (errors: string[]): ValidationResult => ({ ok: errors.length === 0, errors });
const safeDate = (value: unknown): boolean => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d{3})?Z)?$/u.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value.slice(0, 10);
};
const appAsset = (value: unknown): boolean => typeof value === 'string' &&
  /^assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:avif|webp|png|jpe?g|svg)$/iu.test(value);
const isHttps = (value: unknown, allowedHosts?: readonly string[]): boolean => {
  if (!textValue(value, 400)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password &&
      (allowedHosts ? !url.port && allowedHosts.includes(url.hostname) : true);
  } catch {
    return false;
  }
};

const validator = () => {
  const errors: string[] = [];
  const fail = (path: string, reason: string): void => {
    if (errors.length < MAX_CONFIG_ERRORS) errors.push(`${path}：${reason}`);
  };
  const shape = (value: unknown, path: string, keys: readonly string[], required: readonly string[] = keys): Record<string, unknown> | null => {
    if (value === null || typeof value !== 'object' || Array.isArray(value) ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
      fail(path, '必須為 JSON 物件');
      return null;
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const clean: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of Reflect.ownKeys(descriptors)) {
      if (typeof key !== 'string' || !keys.includes(key)) {
        fail(path, '含有未允許的欄位');
        continue;
      }
      const d = descriptors[key];
      if (!d || !d.enumerable || !('value' in d)) {
        fail(path + '.' + key, '必須為一般 JSON 欄位');
        continue;
      }
      clean[key] = d.value;
    }
    for (const key of required) {
      if (!Object.hasOwn(clean, key)) fail(path + '.' + key, '缺少欄位');
    }
    return clean;
  };
  const array = (value: unknown, path: string, min: number, max: number): unknown[] | null => {
    if (!Array.isArray(value) || value.length < min || value.length > max) {
      fail(path, `須有 ${min}–${max} 項`);
      return null;
    }
    const items: unknown[] = [];
    if (Reflect.ownKeys(value).length !== value.length + 1) {
      fail(path, '陣列不得有缺項或未允許的欄位');
      return null;
    }
    for (let i = 0; i < value.length; i += 1) {
      const d = Object.getOwnPropertyDescriptor(value, i);
      if (!d || !d.enumerable || !('value' in d)) {
        fail(`${path}[${i}]`, '必須為一般 JSON 項目');
        return null;
      }
      items.push(d.value);
    }
    return items;
  };
  const check = (pass: boolean, path: string, reason: string): void => { if (!pass) fail(path, reason); };
  return { errors, fail, shape, array, check };
};

type Validator = ReturnType<typeof validator>;
const footprint = (v: Validator, value: unknown, path: string, withHeight = false) => {
  if (value === null) return null;
  const keys = withHeight ? ['widthMm', 'depthMm', 'heightMm'] : ['widthMm', 'depthMm'];
  const data = v.shape(value, path, keys);
  if (!data) return null;
  for (const k of keys) v.check(numeric(data[k], 1, 20_000, true), path + '.' + k, '須為正整數毫米');
  return data;
};
const money = (v: Validator, value: unknown, path: string): void => {
  if (value === null) return;
  const data = v.shape(value, path, ['amount', 'taxIncluded']);
  if (!data) return;
  v.check(numeric(data.amount, 0, MAX_MONEY, true), path + '.amount', '須為非負整數元');
  v.check(bool(data.taxIncluded), path + '.taxIncluded', '須註明是否含稅');
};
const workRate = (v: Validator, value: unknown, path: string) => {
  if (value === null) return null;
  const amountKeys = ['basic', 'perUnit', 'perPing', 'minimum'];
  const data = v.shape(value, path, [...amountKeys, 'regionalShare', 'taxIncluded']);
  if (!data) return null;
  for (const k of amountKeys) v.check(numeric(data[k], 0, MAX_MONEY, true), path + '.' + k, '須為非負整數元');
  v.check(numeric(data.regionalShare, 0, 1), path + '.regionalShare', '人工／運輸分攤須在 0 至 1 間');
  v.check(bool(data.taxIncluded), path + '.taxIncluded', '須註明是否含稅');
  return data;
};

const equipmentStructure = (v: Validator, item: unknown, p: string, geometryOnly: boolean): string | null => {
  const fields = ['id', 'model', 'brand', 'kind', 'enabled', 'verification', 'source', 'dimensions', 'washKg', 'dryKg',
    'serviceClearanceMm', 'power', 'water', 'drainage', 'exhaust', 'gas', 'gasTypes', 'price', 'photo', 'photoVerified'];
  const d = v.shape(item, p, fields, geometryOnly ? fields.filter((k) => !['washKg', 'dryKg', 'price', 'photo', 'photoVerified'].includes(k)) : fields);
  if (!d) return null;
  const validId = typeof d.id === 'string' && /^[A-Z0-9][A-Z0-9_-]{0,63}$/u.test(d.id);
  v.check(validId, p + '.id', '須為穩定設備 ID（大寫英數、-、_）');
  v.check(!inList(d.id, RETIRED_MODEL_IDS), p + '.id', '此設備 ID 已退役，請備份原設定並依新版設備目錄重新建立，不可沿用或對應其他型號');
  for (const k of ['model', 'brand']) v.check(textValue(d[k], 100), p + '.' + k, '須為非空文字');
  if (textValue(d.model, 100)) {
    v.check(!inList(normalizedModelName(d.model), RETIRED_MODEL_NAMES), p + '.model', '此型號已退出初始目錄，請備份原設定並重新選擇，不可視為新版型號別名');
  }
  const validKind = inList(d.kind, KIND);
  v.check(validKind, p + '.kind', '設備類型不支援');
  v.check(bool(d.enabled), p + '.enabled', '須為布林值');
  v.check(inList(d.verification, ['pending', 'verified']), p + '.verification', '須標記核對狀態');
  v.check(d.source === null || isHttps(d.source), p + '.source', '須為 HTTPS 規格來源或 null');
  footprint(v, d.dimensions, p + '.dimensions', true);
  if (!geometryOnly) for (const k of ['washKg', 'dryKg']) {
    v.check(d[k] === null || numeric(d[k], 0.1, 1000), p + '.' + k, '須為正公斤數或 null');
  }
  v.check(d.serviceClearanceMm === null || numeric(d.serviceClearanceMm, 0, 5000, true), p + '.serviceClearanceMm', '須為非負整數毫米或 null');
  for (const k of ['power', 'water', 'drainage', 'exhaust', 'gas']) {
    v.check(nullable(bool)(d[k]), p + '.' + k, '須為布林值或 null');
  }
  if (validKind) {
    const kind = d.kind as EquipmentKind;
    const washing = hasWash(kind);
    v.check((d.water === null || d.water === washing) && (d.drainage === null || d.drainage === washing),
      p + '.water/drainage', '給排水須與洗衣功能一致');
    if (!geometryOnly) v.check((washing || d.washKg === null) && (hasDry(kind) || d.dryKg === null), p + '.washKg/dryKg', '不可指定不適用的容量');
  }
  if (d.gasTypes !== null) {
    const gases = v.array(d.gasTypes, p + '.gasTypes', 0, 2);
    if (gases) {
      v.check(gases.every((x) => inList(x, GAS_TYPES)) && new Set(gases).size === gases.length, p + '.gasTypes', '氣種未支援或重複');
      v.check(d.gas === null || (d.gas ? gases.length > 0 : gases.length === 0), p + '.gasTypes', '氣種與瓦斯適用狀態矛盾');
    }
  }
  if (!geometryOnly) {
    money(v, d.price, p + '.price');
    v.check(d.photo === null || appAsset(d.photo), p + '.photo', '須為本機 assets/ 圖檔路徑或 null');
    v.check(bool(d.photoVerified) && (d.photoVerified !== true || d.photo !== null), p + '.photoVerified', '照片核准須有對應圖檔');
  }
  return validId ? d.id as string : null;
};

const structure = (value: unknown, geometryOnly = false): ValidationResult => {
  const v = validator();
  const fields = ['schemaVersion', 'configVersion', 'updatedAt', 'status', 'release', 'equipment',
    'pricing', 'spaceRules', 'recommendation', 'decoration', 'region', 'fixtures', 'tanks', 'brand', 'contact'];
  const data = v.shape(value, '設定', fields, geometryOnly ? ['schemaVersion', 'status', 'equipment', 'spaceRules', 'fixtures', 'tanks'] : fields);
  if (!data) return output(v.errors);
  v.check(data.schemaVersion === 1, 'schemaVersion', '不支援的版本');
  v.check(inList(data.status, ['draft', 'test', 'production']), 'status', '須為 draft、test 或 production');
  if (!geometryOnly) {
    v.check(textValue(data.configVersion, 64), 'configVersion', '須指定設定版本');
    v.check(safeDate(data.updatedAt), 'updatedAt', '須為有效 ISO 日期');
    const release = v.shape(data.release, 'release', ['approved', 'calibrated']);
    if (release) {
      v.check(bool(release.approved), 'release.approved', '須註明公司核准');
      v.check(bool(release.calibrated), 'release.calibrated', '須註明實際案例校正');
    }
  }
  const items = v.array(data.equipment, 'equipment', 1, 32);
  const uniqueIds = new Set<string>();
  items?.forEach((entry, i) => {
    const id = equipmentStructure(v, entry, `equipment[${i}]`, geometryOnly);
    if (id !== null) {
      if (uniqueIds.has(id)) v.fail(`equipment[${i}].id`, '設備 ID 重複');
      uniqueIds.add(id);
    }
  });
  if (!geometryOnly) {
    const pricing = v.shape(data.pricing, 'pricing', ['transport', 'utilities', 'signage', 'taxRate']);
    if (pricing) {
      const transport = workRate(v, pricing.transport, 'pricing.transport');
      v.check(!transport || transport.perPing === 0, 'pricing.transport.perPing', '運輸不按坪數計費');
      money(v, pricing.signage, 'pricing.signage');
      const utility = v.shape(pricing.utilities, 'pricing.utilities', UTILITY_KEYS);
      if (utility) for (const k of UTILITY_KEYS) workRate(v, utility[k], 'pricing.utilities.' + k);
      v.check(pricing.taxRate === null || numeric(pricing.taxRate, 0, 0.3), 'pricing.taxRate', '稅率須在 0 至 0.3 間或 null');
    }
  }
  const dimMin: Record<string, number> = {
    serviceMm: 750, serviceDoorMm: 750, singleAisleMm: 1100, doubleAisleMm: 1400,
    equipmentGapMm: 20, islandAisleMm: 1100, islandEndClearanceMm: 750,
  };
  const space = v.shape(data.spaceRules, 'spaceRules', Object.keys(dimMin));
  if (space) for (const [k, min] of Object.entries(dimMin)) {
    v.check((k === 'islandEndClearanceMm' && space[k] === null) || numeric(space[k], min, 5000, true),
      'spaceRules.' + k, `須為至少 ${min} 毫米`);
  }
  if (!geometryOnly) {
    const scores = v.shape(data.recommendation, 'recommendation', WEIGHT_KEYS);
    if (scores) {
      let sum = 0;
      for (const k of WEIGHT_KEYS) {
        const n = scores[k];
        if (numeric(n, 0, 100)) sum += n;
        else v.fail('recommendation.' + k, '權重須在 0 至 100 間');
      }
      v.check(Math.abs(sum - 100) < 1e-7, 'recommendation', '權重總和須為 100');
    }
    const decorations = v.shape(data.decoration, 'decoration', DECORATIONS);
    if (decorations) for (const k of DECORATIONS) {
      const rate = workRate(v, decorations[k], 'decoration.' + k);
      // Decoration uses floor area, not equipment count.
      v.check(!rate || rate.perUnit === 0, 'decoration.' + k + '.perUnit', '裝潢不按設備台數計費');
    }
  
    const region = v.array(data.region, 'region', 1, COUNTIES.length);
    const uniqueCounties = new Set<string>();
    region?.forEach((entry, i) => {
      const path = `region[${i}]`;
      const d = v.shape(entry, path, ['county', 'manual', 'multiplier']);
      if (!d) return;
      const name = typeof d.county === 'string' ? normalizeCounty(d.county) : '';
      v.check(inList(name, COUNTIES) && name === d.county, path + '.county', '須為標準縣市全名');
      if (uniqueCounties.has(name)) v.fail(path + '.county', '縣市重複');
      uniqueCounties.add(name);
      v.check(bool(d.manual) && (!MANUAL_COUNTIES.has(name) || d.manual), path + '.manual', '離島必須人工評估');
      v.check((d.multiplier === null || numeric(d.multiplier, 0.1, 5)) && (d.manual !== true || d.multiplier === null), path + '.multiplier', '係數須為正數或 null，人工評估須為 null');
    });
  }
  const fixtures = v.array(data.fixtures, 'fixtures', FIXTURE_KEYS.length, FIXTURE_KEYS.length);
  const uniqueFixtures = new Set<FixtureKind>();
  fixtures?.forEach((entry, i) => {
    const path = `fixtures[${i}]`;
    const d = v.shape(entry, path, ['kind', 'footprint', 'price', 'quantity'], geometryOnly ? ['kind', 'footprint', 'quantity'] : undefined);
    if (!d) return;
    if (inList(d.kind, FIXTURE_KEYS) && !uniqueFixtures.has(d.kind)) uniqueFixtures.add(d.kind);
    else v.fail(path + '.kind', '必要設施類型不支援或重複');
    const a = footprint(v, d.footprint, path + '.footprint');
    if (!geometryOnly) money(v, d.price, path + '.price');
    v.check(d.quantity === null || numeric(d.quantity, 1, 64, true), path + '.quantity', '須為正整數或 null');
    if (d.kind === 'mobilePayment') v.check(d.footprint === null, path + '.footprint', '純行動支付不另列物理占位');
    if (d.kind === 'table' && a) {
      v.check(numeric(a.widthMm, 1400, 20_000, true) && numeric(a.depthMm, 900, 20_000, true),
        path + '.footprint', '中島至少 1400 mm × 900 mm');
    }
  });
  const tanks = v.array(data.tanks, 'tanks', 1, TANK_KEYS.length);
  const uniqueTanks = new Set<typeof TANK_KEYS[number]>();
  tanks?.forEach((entry, i) => {
    const path = `tanks[${i}]`;
    const d = v.shape(entry, path, ['tier', 'footprint', 'price'], geometryOnly ? ['tier', 'footprint'] : undefined);
    if (!d) return;
    if (inList(d.tier, TANK_KEYS) && !uniqueTanks.has(d.tier)) uniqueTanks.add(d.tier);
    else v.fail(path + '.tier', '水塔級距不支援或重複');
    footprint(v, d.footprint, path + '.footprint');
    if (!geometryOnly) money(v, d.price, path + '.price');
  });
  if (!geometryOnly) {
    const brand = v.shape(data.brand, 'brand', ['name', 'logo', 'approved']);
    if (brand) {
      v.check(brand.name === null || textValue(brand.name, 100), 'brand.name', '須為品牌文字或 null');
      v.check(brand.logo === null || appAsset(brand.logo), 'brand.logo', '須為本機 assets/ 圖檔路徑或 null');
      v.check(bool(brand.approved), 'brand.approved', '須註明核准狀態');
    }
    const contact = v.shape(data.contact, 'contact', ['lineUrl', 'telephone', 'approved']);
    if (contact) {
      v.check(contact.lineUrl === null || isHttps(contact.lineUrl, ['line.me', 'lin.ee']), 'contact.lineUrl', '須為官方 LINE HTTPS 網址或 null');
      v.check(contact.telephone === null || (typeof contact.telephone === 'string' && /^\+?[0-9() -]{6,24}$/u.test(contact.telephone) &&
        contact.telephone.replace(/[^0-9]/gu, '').length >= 6),
        'contact.telephone', '須為有效電話文字或 null');
      v.check(bool(contact.approved), 'contact.approved', '須註明核准狀態');
    }
  }
  return output(v.errors);
};

/** Validates only the JSON fields which the geometry/energy model uses.
 * Does not validate monetary values, region, decoration, or release eligibility. */
export const validateConfigurationGeometry = (value: unknown): ValidationResult => structure(value, true);

export const equipmentGaps = (item: EstimateConfig['equipment'][number], verified: boolean): string[] => {
  const errors: string[] = [];
  if (item.dimensions === null || item.serviceClearanceMm === null ||
      (hasWash(item.kind) && item.washKg === null) || (hasDry(item.kind) && item.dryKg === null)) errors.push('尺寸、維修或容量規格');
  if ([item.power, item.water, item.drainage, item.exhaust, item.gas].includes(null) || item.gasTypes === null) errors.push('機電條件與氣種');
  if (item.price === null) errors.push('估價專用價格');
  if (verified && (item.verification !== 'verified' || item.source === null || !item.photoVerified || item.photo === null)) errors.push('實機規格／圖片來源與許可');
  return errors;
};

const releaseGaps = (config: EstimateConfig): string[] => {
  const errors: string[] = [];
  if (config.status !== 'production') errors.push('設定狀態不是 production');
  if (!config.release.approved || !config.release.calibrated) errors.push('缺少公司發布核准或實際案例校正');
  if (!config.brand.approved || config.brand.name === null || config.brand.logo === null) errors.push('缺少已核准品牌名稱或 LOGO');
  if (!config.contact.approved || config.contact.lineUrl === null || config.contact.telephone === null) errors.push('缺少已核准 LINE 或電話');
  const enabled = config.equipment.filter((item) => item.enabled);
  if (!enabled.some((item) => hasWash(item.kind)) || !enabled.some((item) => hasDry(item.kind))) errors.push('缺少啟用的洗衣或烘衣設備');
  for (const item of enabled) {
    for (const gap of equipmentGaps(item, true)) errors.push(`設備 ${item.id} 缺少${gap}`);
  }
  if (config.pricing.transport === null || config.pricing.signage === null || config.pricing.taxRate === null ||
      DECORATIONS.some((d) => config.decoration[d] === null) || UTILITY_KEYS.some((k) => config.pricing.utilities[k] === null)) {
    errors.push('裝潢、機電與其他必要計價或稅率尚未齊全');
  }
  if (config.spaceRules.islandEndClearanceMm === null) errors.push('缺少核對過的中島端部通行距離');
  for (const f of config.fixtures) {
    if (f.price === null || f.quantity === null || (f.kind !== 'mobilePayment' && f.footprint === null)) errors.push(`必要設施 ${f.kind} 尚未齊全`);
  }
  for (const tier of [1000, 2000, 3000, 5000]) {
    const tank = config.tanks.find((t) => t.tier === tier);
    if (!tank || tank.footprint === null || tank.price === null) errors.push(`水塔 ${tier}L 尚未齊全`);
  }
  const multi = config.tanks.find((t) => t.tier === 'multi');
  if (multi && (multi.footprint === null) !== (multi.price === null)) errors.push('多組水塔須同時確認占位與價格，或維持人工評估');
  for (const county of COUNTIES) {
    const r = config.region.find((e) => e.county === county);
    if (!r || (!r.manual && r.multiplier === null)) errors.push(`地區 ${county} 尚未齊全`);
  }
  return errors;
};

export const validateConfig = (value: unknown): ValidationResult => {
  const result = structure(value);
  if (!result.ok) return result;
  const config = value as EstimateConfig;
  return config.status === 'production' ? output(releaseGaps(config)) : result;
};

export const isProductionReady = (value: unknown): ValidationResult => {
  const result = structure(value);
  return result.ok ? output(releaseGaps(value as EstimateConfig)) : result;
};
