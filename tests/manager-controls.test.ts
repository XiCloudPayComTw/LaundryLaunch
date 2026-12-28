import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { draftConfig, isProductionReady, type EstimateConfig } from '@laundrylaunch/estimate-core';
import {
  blankNumber, checkEditor, compareEditor, parseWorkspace, stringify, toEditingDraft, updateEditorField,
} from '../apps/offline-manager/src/config-editor.ts';
import { makeTrialScope, trialScopeMatches } from '../apps/offline-manager/src/trial.ts';
import { syntheticConfig, syntheticInput } from './fixtures/synthetic.ts';

describe('視覺設定欄位與發布隔離', () => {
  test('待確認空值不默默變成零，編輯欄位及差異報告保留型別/巢狀路徑', () => {
    assert.equal(blankNumber(''), null);
    assert.equal(blankNumber('   '), null);
    assert.equal(blankNumber('0'), 0);
    assert.equal(blankNumber('2.75'), 2.75);
    const next = updateEditorField(draftConfig, ['equipment', 0, 'washKg'], 12);
    const changed = checkEditor(JSON.stringify(next));
    assert.ok(changed.ok);
    assert.equal(changed.config.equipment[0].washKg, 12);
    assert.equal(changed.config.equipment[0].price, null);
    assert.equal(draftConfig.equipment[0].washKg, null);
    assert.deepEqual(compareEditor(draftConfig, changed.config), {
      count: 1, items: [{ path: 'equipment[0].washKg', before: '待確認', after: '12' }],
    });
  });

  test('編輯撤銷已核實欄位，不用表單產生 production 核准', () => {
    const original = structuredClone(draftConfig);
    original.equipment[0].verification = 'verified';
    original.equipment[0].photo = 'assets/test-only.png';
    original.equipment[0].photoVerified = true;
    original.release = { approved: true, calibrated: true };
    const changed = updateEditorField(original, ['equipment', 0, 'model'], 'HCT020-候選') as EstimateConfig;
    assert.equal(changed.equipment[0].verification, 'pending');
    assert.equal(changed.equipment[0].photoVerified, false);
    assert.deepEqual(changed.release, { approved: false, calibrated: false });
    assert.equal(updateEditorField(changed, ['status'], 'production'), changed);
    assert.equal(updateEditorField(changed, ['release', 'approved'], true), changed);
    assert.equal(updateEditorField(changed, ['equipment', 0, '__proto__', 'bypass'], 'x') !== undefined, true);
    assert.equal(Object.hasOwn(Object.prototype, 'bypass'), false);
    assert.equal(isProductionReady(changed).ok, false);
    const locked = { ...changed, status: 'production' } as const;
    assert.equal(updateEditorField(locked, ['equipment', 0, 'washKg'], 6), locked);
    assert.equal(toEditingDraft(locked).status, 'draft');
    assert.deepEqual(toEditingDraft(locked).release, { approved: false, calibrated: false });
  });

  test('本機草稿往返不自動核准；不相容、無效及私有欄位仍由 schema 阻擋', () => {
    assert.equal(parseWorkspace(null), null);
    const roundtrip = parseWorkspace(stringify(draftConfig));
    assert.ok(roundtrip?.ok);
    assert.deepEqual(roundtrip.config, draftConfig);
    for (const bad of [
      '{"constructor":{}}',
      JSON.stringify({ ...draftConfig, schemaVersion: 998 }),
      JSON.stringify({ ...draftConfig, purchaseCost: 123, apiKey: 'fake' }),
      JSON.stringify(updateEditorField(draftConfig, ['equipment', 0, 'washKg'], -1)),
    ]) assert.equal(parseWorkspace(bad)?.ok, false);
  });
});

// 同版本不是同資料。每份結果只屬於當時的 workspace 與有效條件。
test('試算 scope 的記憶體身份、工作區、輸入與實際有效條件均必須相符', () => {
  const config = syntheticConfig();
  const input = syntheticInput();
  const initial = makeTrialScope(config, 1, 2, input);
  assert.equal(trialScopeMatches(initial, makeTrialScope(config, 1, 2, structuredClone(input))), true);
  const imported = structuredClone(config);
  imported.equipment[0].price = { amount: 1_500_000, taxIncluded: false };
  assert.equal(imported.configVersion, config.configVersion);
  assert.equal(trialScopeMatches(initial, makeTrialScope(imported, 1, 2, input)), false);
  assert.equal(trialScopeMatches(initial, makeTrialScope(config, 2, 2, input)), false);
  assert.equal(trialScopeMatches(initial, makeTrialScope(config, 1, 3, input)), false);
  assert.equal(trialScopeMatches(initial, makeTrialScope(config, 1, 2, {...input, areaPing: 55})), false);
  assert.equal(trialScopeMatches(initial, makeTrialScope(config, 1, 2, {...input, equipment: [{id:'EQ-006', quantity:1}]})), false);
});
