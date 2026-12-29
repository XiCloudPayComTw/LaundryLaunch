import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { draftConfig } from '@laundrylaunch/estimate-core';
import { collectReadiness } from '../apps/offline-manager/src/manager-readiness.ts';
import { checkEditor, stringify, updateEditorField } from '../apps/offline-manager/src/config-editor.ts';
import { runEditorTrial } from '../apps/offline-manager/src/trial.ts';
import { syntheticConfig, syntheticInput } from './fixtures/synthetic.ts';

describe('離線估價資料缺口清單', () => {
  test('涵蓋既有 11 模組；已批准發佈另外確認，缺口不破壞草稿 JSON 格式', () => {
    const before = stringify(draftConfig);
    const groups = collectReadiness(draftConfig);
    assert.deepEqual(groups.flatMap(group => group.module ? [group.module] : []), [1,2,3,4,5,6,7,8,9,10,11]);
    assert.ok(groups.filter(group => group.module).every(group => group.rows.some(row => row.missing.length)));
    assert.equal(groups.find(group => group.id === 'equipment')?.rows.length, 8);
    assert.equal(groups.find(group => group.id === 'tanks')?.rows.length, 4);
    assert.equal(groups.find(group => group.id === 'fixtures')?.rows.length, 6);
    assert.ok(groups.find(group => group.id === 'release')?.rows[0]?.missing.includes('公司發布核准'));
    assert.equal(checkEditor(before).ok, true);
    assert.equal(stringify(draftConfig), before);
  });

  test('編輯中部分費率與價格能定位到欄位；明確 0 及未稅不是缺值', () => {
    const withZero = updateEditorField(draftConfig, ['equipment', 0, 'price'], { amount: 0, taxIncluded: false });
    const withPartialRate = updateEditorField(withZero, ['pricing', 'transport'], {
      basic: 0, perUnit: null, perPing: 0, minimum: 0, regionalShare: 0, taxIncluded: false,
    });
    const groups = collectReadiness(withPartialRate);
    const model = groups.find(group => group.id === 'equipment')?.rows.find(row => row.label === 'HCT020');
    assert.ok(model);
    assert.ok(model.missing.includes('寬（mm）'));
    assert.ok(!model.missing.includes('含稅／未稅口徑'));
    assert.ok(!model.missing.includes('設備估價單價（NT$／台）'));
    assert.deepEqual(groups.find(group => group.id === 'transport')?.rows[0]?.missing, ['實體每台費']);
    assert.equal(checkEditor(JSON.stringify(withPartialRate)).ok, false);
  });

  test('不要求停用機型、無實體行動支付及離島人工區的指定資料；有填多組水塔須具備雙項', () => {
    const config = syntheticConfig();
    config.equipment[0].enabled = false;
    const tank = config.tanks.find(t => t.tier === 'multi');
    assert.ok(tank);
    tank.price = null;
    const groups = collectReadiness(config);
    assert.ok(!groups.find(group => group.id === 'equipment')?.rows.some(row => row.label === 'HCT020'));
    assert.deepEqual(groups.find(group => group.id === 'fixtures')?.rows.find(row => row.label.startsWith('行動支付'))?.missing, []);
    assert.deepEqual(groups.find(group => group.id === 'region')?.rows.find(row => row.label === '澎湖縣')?.missing, []);
    assert.deepEqual(groups.find(group => group.id === 'tanks')?.rows.find(row => row.label === '多組水塔')?.missing,
      ['水塔加壓整組價（NT$／組）', '含稅／未稅口徑']);
  });

  test('工作台手選及推薦出價閘門：缺資料不出價、已知衝突 invalid、合成只回測試區間', () => {
    const input = syntheticInput();
    const recommended = { ...input, equipment: [], mode: 'recommended' as const };
    for (const trialInput of [input, recommended]) {
      const draft = runEditorTrial(draftConfig, trialInput);
      assert.equal(draft.result?.status, 'pending');
      assert.equal(draft.result?.range, null);
      const readyFixture = runEditorTrial(syntheticConfig(), trialInput);
      assert.equal(readyFixture.result?.status, 'test');
      assert.ok(readyFixture.result?.range);
    }
    const geometryKnown = syntheticConfig();
    geometryKnown.equipment[0].price = null;
    assert.equal(runEditorTrial(geometryKnown, { ...input, gas: 'natural', naturalGasConnection: 'existing' }).result?.status, 'invalid');
    assert.equal(runEditorTrial(geometryKnown, input).result?.range, null);
    assert.equal(runEditorTrial(syntheticConfig(), { ...recommended, areaPing: 19 }).result?.status, 'invalid');
  });
});
