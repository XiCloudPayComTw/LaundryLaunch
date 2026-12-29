import { COUNTIES, MANUAL_COUNTIES } from '@laundrylaunch/estimate-core/draft';
import { DECORATIONS, hasDry, hasWash, UTILITY_KEYS } from '@laundrylaunch/estimate-core/validation';
import type { EquipmentKind } from '@laundrylaunch/estimate-core';
import { at, type FieldPath } from './config-editor.ts';

export type ReadinessSection = 'equipment' | 'pricing' | 'decoration' | 'space' | 'regions' | 'branding' | 'rules';
interface ReadinessRow { label: string; missing: string[] }
export interface ReadinessGroup {
  id: string;
  title: string;
  module?: number;
  section: ReadinessSection;
  rows: ReadinessRow[];
  note?: string;
}

export const utilityNames = { electricity: '電力', water: '給水', drainage: '排水', exhaust: '排風', gas: '瓦斯' };
export const fixtureNames = {
  table: '摺衣桌', basketStorage: '洗衣籃收納', cameras: '監視系統', kiosk: '兌幣／儲值設備',
  mobilePayment: '行動支付（無實體占位）', detergent: '洗滌用品設備',
};
const enums = ['washer', 'dryer', 'stackDryer', 'washerDryer', 'stackWasherDryer'] as const;
const entries = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const text = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
const flag = (value: unknown) => typeof value === 'boolean';
const reviewed = (value: unknown) => value === true;
const confirmedKind = (value: unknown): value is EquipmentKind => enums.some(kind => kind === value);

type Requirement = readonly [path: FieldPath, label: string, available: (value: unknown) => boolean];
const requirement = (root: unknown, label: string, fields: readonly Requirement[]): ReadinessRow => ({
  label,
  missing: fields.flatMap(([path, title, present]) => present(at(root, path)) ? [] : [title]),
});

const money = (path: FieldPath, unit: string): Requirement[] => [
  [[...path, 'amount'], unit, number],
  [[...path, 'taxIncluded'], '含稅／未稅口徑', flag],
];
const size = (path: FieldPath): Requirement[] => [
  [[...path, 'widthMm'], '寬（mm）', number],
  [[...path, 'depthMm'], '深（mm）', number],
];
const rate = (path: FieldPath, options: { perUnit: boolean; perPing: boolean }): Requirement[] => [
  [[...path, 'basic'], '基本費', number],
  ...(options.perUnit ? [[[...path, 'perUnit'], '實體每台費', number] as const] : []),
  ...(options.perPing ? [[[...path, 'perPing'], '每實坪增量', number] as const] : []),
  [[...path, 'minimum'], '最低費', number],
  [[...path, 'regionalShare'], '人工／運送適用區域係數比例', number],
  [[...path, 'taxIncluded'], '整組費率含稅／未稅口徑', flag],
];

const requiredTankTiers = [1000, 2000, 3000, 5000] as const;
const decorationNames = { A: 'A 潔白簡約', B: 'B 摩登質感', C: 'C 精品旗艦' };

/** Presence-and-review checklist, not valuation, schema validation or publication approval.
 * Inspects immutable editor data, including incomplete groups which are not valid JSON yet. */
export const collectReadiness = (config: unknown): ReadinessGroup[] => {
  const active = entries(at(config, ['equipment'])).filter(row => at(row, ['enabled']) !== false);
  const models = active.map((model, index) => {
    const name = at(model, ['model']);
    const id = at(model, ['id']);
    const kind = at(model, ['kind']);
    return requirement(model, text(name) ? name : text(id) ? id : `機型 ${index + 1}`, [
      ...money(['price'], '設備估價單價（NT$／台）'),
      ...size(['dimensions']),
      [['dimensions', 'heightMm'], '高（mm）', number],
      [['serviceClearanceMm'], '實機維修清距（mm）', number],
      ...(confirmedKind(kind) && hasWash(kind) ? [[['washKg'], '洗衣容量（kg）', number] as const] : []),
      ...(confirmedKind(kind) && hasDry(kind) ? [[['dryKg'], '烘衣容量（kg）', number] as const] : []),
      ...Object.entries(utilityNames).map(([utility, label]) => [[utility === 'electricity' ? 'power' : utility], `是否需要${label}`, flag] as const),
      [['gasTypes'], '適用氣種或確認無氣種', Array.isArray],
      [['source'], '本地完整型號的規格來源', text],
      [['verification'], '實機規格核對', value => value === 'verified'],
      [['photo'], '可公開的實機照片路徑', text],
      [['photoVerified'], '核對照片與使用權', reviewed],
    ]);
  });
  if (!active.some(model => {
    const kind = at(model, ['kind']);
    return confirmedKind(kind) && hasWash(kind);
  })) models.push({ label: '機種覆蓋', missing: ['至少一種已啟用的洗衣機型'] });
  if (!active.some(model => {
    const kind = at(model, ['kind']);
    return confirmedKind(kind) && hasDry(kind);
  })) models.push({ label: '機種覆蓋', missing: ['至少一種已啟用的烘衣機型'] });

  const tanks = entries(at(config, ['tanks']));
  const tankRows = requiredTankTiers.map(tier => requirement(tanks.find(item => at(item, ['tier']) === tier), `${tier} L`, [
    ...size(['footprint']),
    ...money(['price'], '水塔加壓整組價（NT$／組）'),
  ]));
  const multi = tanks.find(item => at(item, ['tier']) === 'multi');
  if (multi && (at(multi, ['footprint']) != null || at(multi, ['price']) != null)) tankRows.push(requirement(multi, '多組水塔', [
    ...size(['footprint']),
    ...money(['price'], '水塔加壓整組價（NT$／組）'),
  ]));

  const fixtures = entries(at(config, ['fixtures']));
  const region = entries(at(config, ['region']));
  return [
    { id: 'equipment', module: 1, title: '設備', section: 'equipment', rows: models,
      note: '只列啟用的機型。供應商包價先確認拆項；不把另外計收的運送與基本安裝重算進單價。' },
    { id: 'transport', module: 2, title: '運送與基本安裝', section: 'pricing', rows: [
      requirement(config, '運送與基本安裝', rate(['pricing', 'transport'], { perUnit: true, perPing: false })),
    ], note: '基本出車加實體台數；不按槽數或坪數計費。' },
    { id: 'decoration', module: 3, title: '室內裝潢', section: 'decoration', rows: DECORATIONS.map(decoration =>
      requirement(config, decorationNames[decoration], rate(['decoration', decoration], { perUnit: false, perPing: true }))),
    note: '僅按實坪；不得另計重複的設計／工程管理。' },
    ...UTILITY_KEYS.map((utility, index): ReadinessGroup => ({
      id: utility, module: index + 4, title: utilityNames[utility], section: 'pricing',
      rows: [requirement(config, utilityNames[utility], rate(['pricing', 'utilities', utility], { perUnit: true, perPing: true }))],
      note: '僅該案需要才計費；清冊列齊供不同案型使用，不代表每案五工項全收。',
    })),
    { id: 'tanks', module: 9, title: '水塔與加壓', section: 'space', rows: tankRows,
      note: '整組含基本安裝及指定配件。多組可維持人工評估，若填則占位與價格要同時確認。' },
    { id: 'fixtures', module: 10, title: '必要附屬設施', section: 'space',
      rows: Object.entries(fixtureNames).map(([kind, label]) =>
        requirement(fixtures.find(item => at(item, ['kind']) === kind), label, [
          [['quantity'], '數量', number],
          ...(kind === 'mobilePayment' ? [] : size(['footprint'])),
          ...money(['price'], '附屬設施單價（NT$／件或套）'),
        ])),
      note: '單價乘數量；已含裝潢或機電配件不可重算。' },
    { id: 'signage', module: 11, title: '招牌與品牌視覺', section: 'pricing',
      rows: [requirement(config, '招牌固定預算', money(['pricing', 'signage'], '固定價（NT$／案）'))] },
    { id: 'region', title: '區域係數', section: 'regions', rows: COUNTIES.map(county => {
      const entry = region.find(item => at(item, ['county']) === county);
      return requirement(entry, county, entry && (MANUAL_COUNTIES.has(county) || at(entry, ['manual']) === true)
        ? [] : [[['multiplier'], '區域係數', number]]);
    }), note: '只調整核定人工／運輸比例；人工評估區不填係數。' },
    { id: 'tax', title: '稅率設定', section: 'rules',
      rows: [requirement(config, '核定稅率', [[['pricing', 'taxRate'], '稅率比例', number]])],
      note: '只套用於未稅部分。已含稅的金額不再加稅。' },
    { id: 'clearance', title: '空間規則', section: 'space',
      rows: [requirement(config, '中島動線', [[['spaceRules', 'islandEndClearanceMm'], '中島端部通行距離（mm）', number]])] },
    { id: 'branding', title: '品牌與聯絡', section: 'branding',
      rows: [
        requirement(config, '公司品牌', [[['brand', 'name'], '核定名稱', text], [['brand', 'logo'], 'LOGO 路徑', text],
          [['brand', 'approved'], '素材核對', reviewed]]),
        requirement(config, '公開聯繫', [[['contact', 'lineUrl'], '官方 LINE', text], [['contact', 'telephone'], '電話', text],
          [['contact', 'approved'], '聯繫方式核對', reviewed]]),
      ] },
    { id: 'release', title: '發布與案例校正（另行核准）', section: 'rules',
      rows: [requirement(config, '正式發布門檻', [
        [['status'], '正式候選狀態', value => value === 'production'],
        [['release', 'approved'], '公司發布核准', reviewed],
        [['release', 'calibrated'], '現勘案例校正', reviewed],
      ])], note: '本工具不授權發布，不能從欄位齊全或試算結果推定核准。' },
  ];
};
