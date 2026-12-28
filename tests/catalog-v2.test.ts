import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  configurationPreflight, draftConfig, evaluateEstimate, INITIAL_EQUIPMENT_CATALOG, isProductionReady,
  RETIRED_MODEL_IDS, RETIRED_MODEL_NAMES, slotCounts, validateConfig,
} from '@laundrylaunch/estimate-core';
import { utilityCounts } from '../packages/estimate-core/src/pricing.ts';
import { checkEditor, stringify } from '../apps/offline-manager/src/config-editor.ts';
import {
  catalogReviewStep, parseSavedDraft, serializeDraft,
} from '../apps/public-estimator/src/features/estimate/draft.ts';
import { syntheticConfig, syntheticInput } from './fixtures/synthetic.ts';

const ids = new Set(draftConfig.equipment.map(({ id }) => id));
const now = Date.UTC(2026, 11, 28, 9);

describe('A 清單資料版與退役安全', () => {
  test('A 草稿資料版提升；精確八款，退役 ID 不復用、實機相容與核准仍待核', () => {
    assert.equal(draftConfig.configVersion, 'draft-2026-12-28.3');
    assert.equal(draftConfig.schemaVersion, 1);
    assert.deepEqual(RETIRED_MODEL_IDS, ['EQ-001', 'EQ-002', 'EQ-003', 'EQ-004', 'EQ-005']);
    assert.deepEqual(RETIRED_MODEL_NAMES, ['HCG020', 'HCG030', 'HCG040', 'HST030', 'HST050']);
    assert.equal(INITIAL_EQUIPMENT_CATALOG.length, 8);
    assert.equal(ids.size, 8);
    for (const id of RETIRED_MODEL_IDS) assert.equal(ids.has(id), false);
    for (const item of draftConfig.equipment) {
      assert.equal(item.verification, 'pending');
      for (const property of ['dimensions', 'serviceClearanceMm', 'washKg', 'dryKg', 'source', 'price', 'photo',
        'water', 'drainage', 'power', 'gas', 'gasTypes', 'exhaust'] as const) assert.equal(item[property], null);
      assert.equal(item.photoVerified, false);
    }
    assert.deepEqual(draftConfig.release, { approved: false, calibrated: false });
    assert.equal(isProductionReady(draftConfig).ok, false);
  });

  test('舊 ID 及舊型號名稱即使改寫大小寫與連字號也不當作 A 的合法設定', () => {
    for (const [id, model] of [['EQ-001', 'HCT020'], ['EXTERNAL-ID', 'hcg-020'], ['OTHER-ID', 'HST030']] as const) {
      const legacy = structuredClone(draftConfig);
      Object.assign(legacy.equipment[0], { id, model });
      const result = validateConfig(legacy);
      assert.equal(result.ok, false);
      assert.match(result.errors.join(' '), /已退役|已退出初始目錄/);
      assert.equal(checkEditor(stringify(legacy)).ok, false);
      assert.equal(isProductionReady(legacy).ok, false);
    }
  });

  test('舊選擇直接送進配置與估價也不能等同新機型或通過舊結果', () => {
    const selection = { ...syntheticInput(), equipment: [{ id: 'EQ-004', quantity: 1 }] };
    const preflight = configurationPreflight(selection, draftConfig);
    assert.equal(preflight.status, 'invalid');
    assert.match(preflight.reasons.join(' '), /已退役|重新選擇/);
    assert.equal(evaluateEstimate(selection, draftConfig).range, null);
  });

  test('HSG 候選下洗上烘 1+1 槽仍只計一實體工程機；HTT 雙烘、WD6 共用槽', () => {
    const [hsg, htt, wd] = ['EQ-HSG030', 'EQ-006', 'EQ-007'].map((id) => {
      const candidate = draftConfig.equipment.find((device) => device.id === id);
      assert.ok(candidate);
      return candidate;
    });
    const selected = [
      { spec: { ...hsg, power: true, water: true, drainage: true, exhaust: true, gas: true }, quantity: 2 },
      { spec: { ...htt, power: true, exhaust: true, gas: true }, quantity: 1 },
      { spec: { ...wd, power: true, water: true, drainage: true, exhaust: true, gas: false }, quantity: 1 },
    ];
    assert.deepEqual(slotCounts(selected), { physical: 4, washers: 2, dryers: 4, shared: 1, washingUnits: 3 });
    assert.deepEqual(utilityCounts(selected), { electricity: 4, water: 3, drainage: 3, exhaust: 4, gas: 3 });
    const pending = configurationPreflight({
      ...syntheticInput(), equipment: [{ id: hsg.id, quantity: 2 }],
    }, draftConfig);
    assert.equal(pending.status, 'pending');
    assert.equal(pending.space?.layout ?? null, null);
    assert.equal(syntheticConfig().status, 'test'); // counts above are synthetic flags, not verified spec assertions.
  });
});

describe('舊草稿安全遷移', () => {
  test('保留無影響設備、欄位及數量，退役與未知 ID 不映射且結果先回設備', () => {
    const original = {
      ...syntheticInput(), equipment: [
        { id: 'EQ-001', quantity: 2 }, { id: 'NOW-UNKNOWN', quantity: 1 },
        { id: 'EQ-006', quantity: 1 }, { id: 'EQ-007', quantity: 2 },
      ],
    };
    const old = parseSavedDraft(serializeDraft('result', original, 'draft-2026-12-28.2', now), ids, now);
    assert.ok(old);
    assert.equal(old.step, 'equipment');
    assert.equal(old.equipmentReviewRequired, true);
    assert.deepEqual(old.answers, { ...original, equipment: original.equipment.slice(2) });
    assert.equal(old.answers.equipment?.some(({ id }) => id === 'EQ-HCT020'), false);
    assert.equal(catalogReviewStep('confirm', true), 'equipment');
    assert.equal(catalogReviewStep('area', true), 'area');
  });

  test('重存及重整不能丟失再確認旗標；全為退役機型時清空設備而不清空條件', () => {
    const old = { ...syntheticInput(), equipment: [{ id: 'EQ-005', quantity: 1 }] };
    const moved = parseSavedDraft(serializeDraft('result', old, 'draft-2026-12-28.2', now), ids, now);
    assert.ok(moved);
    assert.equal(moved.answers.equipment, undefined);
    assert.equal(moved.answers.areaPing, old.areaPing);
    assert.equal(moved.answers.waterTowerLocation, old.waterTowerLocation);
    assert.equal(moved.equipmentReviewRequired, true);
    const second = parseSavedDraft(serializeDraft('result', moved.answers, draftConfig.configVersion, now, true), ids, now);
    assert.ok(second);
    assert.equal(second.step, 'equipment');
    assert.equal(second.equipmentReviewRequired, true);
  });
});
