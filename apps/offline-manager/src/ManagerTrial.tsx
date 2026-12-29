import { useMemo, useState, type FormEvent } from 'react';
import type { Decoration, EstimateInput, Gas, Shape, WaterTowerLocation } from '@laundrylaunch/estimate-core';
import { checkEditor, formatUnvalidated } from './config-editor.ts';
import { makeTrialScope, runEditorTrial, trialScopeMatches, type BoundTrial } from './trial.ts';

const copy = { ready: '此處不產生正式報價', test: '內部測試試算', pending: '資料待確認', invalid: '條件未通過' };
const formatTwd = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 });
const initialConditions = {
  county: '臺中市',
  district: '內部試算',
  areaPing: 20,
  shape: '1:1' as Shape,
  gas: 'lpg' as Gas,
  naturalGasConnection: 'unknown' as NonNullable<EstimateInput['naturalGasConnection']>,
  waterTowerLocation: 'indoor' as WaterTowerLocation,
  decoration: 'A' as Decoration,
  mode: 'manual' as EstimateInput['mode'],
};
type TrialConditions = typeof initialConditions;

export const ManagerTrial = ({ config, workspaceRevision }: { config: unknown; workspaceRevision: number }) => {
  const [conditions, setConditions] = useState<TrialConditions>(initialConditions);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [inputRevision, setInputRevision] = useState(0);
  const [snapshot, setSnapshot] = useState<BoundTrial | null>(null);
  const checked = useMemo(() => checkEditor(formatUnvalidated(config)), [config]);
  const models = checked.ok ? checked.config.equipment.filter(model => model.enabled) : [];
  const regions = checked.ok ? checked.config.region : [];
  const county = regions.some(region => region.county === conditions.county) ? conditions.county : regions[0]?.county ?? '';
  const input: EstimateInput = {
    ...conditions, county, naturalGasConnection: conditions.gas === 'natural' ? conditions.naturalGasConnection : null,
    equipment: conditions.mode === 'recommended' ? [] : models.flatMap(model =>
      counts[model.id] > 0 ? [{ id: model.id, quantity: counts[model.id] }] : []),
  };
  const scope = makeTrialScope(config, workspaceRevision, inputRevision, input);
  // Synchronous render guard: never render an old quote for one frame while effects catch up.
  const trial = snapshot && trialScopeMatches(snapshot.scope, scope) ? snapshot.run : null;

  const set = <K extends keyof TrialConditions>(key: K, value: TrialConditions[K]) => {
    setConditions(previous => ({
      ...previous, [key]: value,
      ...(key === 'gas' && previous.gas !== value ? { naturalGasConnection: 'unknown' } : {}),
    }));
    setInputRevision(previous => previous + 1);
  };

  const run = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!checked.ok) {
      setSnapshot({ scope, run: { result: null, messages: ['請先修正設定驗證錯誤。', ...checked.errors.slice(0, 10)] } });
      return;
    }
    setSnapshot({ scope, run: runEditorTrial(checked.config, input) });
  };

  const testRange = checked.ok && checked.config.status === 'test' && trial?.result?.status === 'test'
    ? trial.result.range : null;
  return <>
    <p className="manager-help">使用共用估價引擎，在此裝置試算假設條件。待確認表示缺資料；條件未通過表示已知有衝突。草稿不出金額，只有明標「僅限測試」且本次所需資料完整才可顯示測試區間。請勿使用客戶資料。</p>
    <form onSubmit={run} className="manager-trial">
      <div className="manager-fields">
        <label className="manager-field">
          <span>試算縣市</span>
          <select className="form-select" value={county} onChange={event => set('county', event.currentTarget.value)} data-qa="manager-trial-county">
            {!regions.length && <option value="">設定待確認</option>}
            {regions.map(region => <option key={region.county}>{region.county}</option>)}
          </select>
        </label>
        <label className="manager-field">
          <span>試算實坪</span>
          <input className="form-control" type="number" required min={20} max={100} step={1}
            value={Number.isFinite(conditions.areaPing) ? conditions.areaPing : ''}
            onChange={event => set('areaPing', event.currentTarget.valueAsNumber)} data-qa="manager-trial-area" />
        </label>
        <label className="manager-field">
          <span>參考格局</span>
          <select className="form-select" value={conditions.shape} onChange={event => set('shape', event.currentTarget.value as Shape)}>
            {(['1:1', '1:1.5', '1:2', '1:3'] as const).map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="manager-field">
          <span>試算能源</span>
          <select className="form-select" value={conditions.gas} onChange={event => set('gas', event.currentTarget.value as Gas)}>
            <option value="lpg">桶裝瓦斯</option><option value="natural">天然氣</option>
          </select>
        </label>
        {conditions.gas === 'natural' && <label className="manager-field">
          <span>天然氣接管現況</span>
          <select className="form-select" value={conditions.naturalGasConnection} data-qa="manager-trial-gas-connection"
            onChange={event => set('naturalGasConnection', event.currentTarget.value as TrialConditions['naturalGasConnection'])}>
            <option value="unknown">待確認</option><option value="existing">已有接管</option><option value="unconnected">尚未接管</option>
          </select>
        </label>}
        <label className="manager-field">
          <span>水塔位置</span>
          <select className="form-select" value={conditions.waterTowerLocation}
            onChange={event => set('waterTowerLocation', event.currentTarget.value as WaterTowerLocation)}>
            <option value="indoor">室內維修區</option><option value="outdoor">戶外</option><option value="roof">頂樓</option>
          </select>
        </label>
        <label className="manager-field">
          <span>裝潢方案</span>
          <select className="form-select" value={conditions.decoration}
            onChange={event => set('decoration', event.currentTarget.value as Decoration)}>
            <option value="A">A 潔白簡約</option><option value="B">B 摩登質感</option><option value="C">C 精品旗艦</option>
          </select>
        </label>
        <label className="manager-field">
          <span>設備方式</span>
          <select className="form-select" value={conditions.mode}
            onChange={event => set('mode', event.currentTarget.value as EstimateInput['mode'])}>
            <option value="manual">手選</option><option value="recommended">找一組推薦</option>
          </select>
        </label>
      </div>
      {conditions.mode === 'manual' && <fieldset className="manager-group">
        <legend>假設設備數量</legend>
        <div className="manager-fields">{models.map(model => <label className="manager-field" key={model.id}>
          <span>{model.model}（台）</span>
          <input className="form-control" type="number" min={0} max={64} step={1} value={counts[model.id] ?? ''}
            data-qa={`manager-trial-qty-${model.id}`} placeholder="不選"
            onChange={event => {
              const value = event.currentTarget.valueAsNumber;
              setCounts(previous => ({ ...previous, [model.id]: Number.isFinite(value) ? value : 0 }));
              setInputRevision(previous => previous + 1);
            }} />
        </label>)}</div>
      </fieldset>}
      <button type="submit" className="btn btn-dark" data-qa="manager-trial-run">執行本機試算</button>
    </form>
    {snapshot && !trial && <p className="manager-notice" role="status" data-qa="manager-trial-stale">設定或試算條件已變更，先前結果已隱藏。請重新試算。</p>}
    {trial && <div className="manager-notice" role="status" data-qa="manager-trial-result" data-status={trial.result?.status ?? 'pending'}>
      <strong>{trial.result ? copy[trial.result.status] : '試算未出價'}</strong>
      {testRange && <p><strong>NT$ {formatTwd.format(testRange.min)} 至 {formatTwd.format(testRange.max)}</strong>（測試，不是正式報價）</p>}
      {!testRange && <p>不提供正式估價。此處不認定店面可施工。</p>}
      {trial.result?.counts && <p>本次設備：{trial.result.counts.physical} 台實體機組，洗槽 {trial.result.counts.washers}、烘槽 {trial.result.counts.dryers}、洗烘共用槽 {trial.result.counts.shared}。</p>}
      {(trial.messages.length > 0 || trial.result?.reasons.length) && <ul>
        {[...trial.messages, ...(trial.result?.reasons ?? [])].slice(0, 24).map((reason, index) => <li key={index}>{reason}</li>)}
      </ul>}
      {!!trial.result?.warnings.length && <details>
        <summary>試算限制及現勘提醒</summary>
        <ul>{trial.result.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
      </details>}
    </div>}
  </>;
};
