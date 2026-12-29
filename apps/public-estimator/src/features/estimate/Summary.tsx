import type { Equipment, EstimateInput, EstimateResult, EquipmentSelection } from '@laundrylaunch/estimate-core'
import { publicConfig } from '../../../release'
import { Contact, liveConfiguration } from '../../components/ApprovedAssets'
import { Icon } from '../../components/Icons'
import { decorationInfo, gasNames, connectionNames, waterInfo } from './content'
import { islands } from './areas'
import type { Step } from './draft'
import { equipmentCapacity } from './QuestionControls'
import { PngExport } from './PngExport'
import { estimatePngModel, estimateScope } from './estimate-png'

interface SummaryProps {
  input: EstimateInput
  models: Equipment[]
  onEdit: (step: Step) => void
}

export const SelectionSummary = ({ input, models, onEdit }: SummaryProps) => {
  const text = (selection: EquipmentSelection) => selection.map(({ id, quantity }) =>
    (models.find((item) => item.id === id)?.model ?? '型號待確認') + ' × ' + quantity).join('、')
  const rows: { term: string; value: string; step: Step }[] = [
    { term: '地區', value: input.county + ' ' + input.district, step: 'county' },
    { term: '店面', value: input.areaPing + ' 坪・' + input.shape, step: 'area' },
    {
      term: '工程', value: gasNames[input.gas] + (input.naturalGasConnection ? '／' + connectionNames[input.naturalGasConnection] : '')
        + '・水塔：' + waterInfo[input.waterTowerLocation].name,
      step: 'gas',
    },
    { term: '設備', value: input.mode === 'manual' ? text(input.equipment) : '希望使用智慧推薦', step: 'mode' },
    { term: '裝潢', value: input.decoration + '｜' + decorationInfo[input.decoration].name, step: 'decoration' },
  ]
  return (
    <dl className="summary-list">
      {rows.map(({ term, value, step }) => (
        <div key={step} className="summary-row">
          <dt>{term}</dt>
          <dd>{value}</dd>
          <button type="button" className="text-button" aria-label={'修改' + term} onClick={() => onEdit(step)}>修改</button>
        </div>
      ))}
    </dl>
  )
}

export const EstimateResultPanel = ({ input, models, onEdit, result, selection, onRestart }: SummaryProps & {
  result: EstimateResult | null
  selection: EquipmentSelection
  onRestart: () => void
}) => {
  const range = liveConfiguration && result?.status === 'ready' ? result.range : null
  const manualRegion = islands.has(input.county) || result?.status === 'invalid'
  const state = range ? 'ready' : manualRegion ? 'manual' : 'pending'
  const modelMap = new Map(models.map((model) => [model.id, model]))
  const png = estimatePngModel(input, models, selection, result, publicConfig)
  return (
    <div className="results">
      <div className="result-hero" data-qa="result-status" data-status={state}>
        <div className="result-hero-top">
          <p className="eyebrow">{range ? '初步估價｜含稅' : '展店規劃摘要'}</p>
          <Icon name="grid" size={22} />
        </div>
        {range ? (
          <>
            <strong className="result-amount">NT$ {range.min.toLocaleString('zh-TW')} – {range.max.toLocaleString('zh-TW')}</strong>
            <p>估價日期：{new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei' }).format()}</p>
          </>
        ) : (
          <>
            <strong className="result-amount">{manualRegion ? '需人工評估' : '價格待確認'}</strong>
            <p>{manualRegion ? '本案目前無法自動提供價格區間。請由專業人員確認店面及設備條件。'
              : '目前只整理已選條件。設備相容性與費用資料核定後，才可試算區間。'}</p>
          </>
        )}
      </div>
      {range && result?.warnings.length ? <ul className="note result-warnings">
        {result.warnings.map((warning) => <li key={warning}>{warning}</li>)}
      </ul> : null}
      {result?.status === 'invalid' && result.reasons.length > 0 && (
        <ul className="note result-warnings">{result.reasons.slice(0, 4).map((reason) => <li key={reason}>{reason}</li>)}</ul>
      )}
      {state === 'pending' && <section className="result-readiness" aria-labelledby="readiness-title">
        <h3 id="readiness-title">還差哪些資料才能估價？</h3>
        <ul>
          <li><strong>設備規格與單價</strong><span>型號版本、尺寸、維修清距、能源與核准售價。</span></li>
          <li><strong>工項範圍與費用</strong><span>基本運送安裝、裝潢、必要設施及地區施工條件。</span></li>
        </ul>
      </section>}
      {input.gas === 'natural' && input.naturalGasConnection !== 'existing' && (
        <p className="note">天然氣外部接管未確認，須現勘並另行估價。</p>
      )}
      <section aria-labelledby="result-equipment">
        <p className="eyebrow">EQUIPMENT</p>
        <h3 id="result-equipment">設備{input.mode === 'manual' ? '需求' : '建議'}</h3>
        {selection.length > 0 ? (
          <ul className="result-equipment-list">
            {selection.map(({ id, quantity }) => {
              const model = modelMap.get(id)
              return <li key={id}>
                <strong>{model?.model ?? '型號待確認'}</strong>
                <span>{equipmentCapacity(model) ?? '規格待確認'}</span>
                <span>{quantity} 台</span>
              </li>
            })}
          </ul>
        ) : <p>尚無可驗證的推薦設備組合。可返回設備步驟手動登記需求，不代表可施工。</p>}
      </section>
      <section aria-labelledby="result-selection">
        <p className="eyebrow">YOUR SELECTION</p>
        <h3 id="result-selection">需求摘要</h3>
        <SelectionSummary input={input} models={models} onEdit={onEdit} />
      </section>
      <section className="scope-grid" aria-label="估價範圍">
        <div>
          <h3>預計包含</h3>
          <p>{estimateScope.included}</p>
        </div>
        <div>
          <h3>不包含</h3>
          <p>{estimateScope.excluded}</p>
        </div>
      </section>
      <PngExport model={png} />
      {liveConfiguration && <Contact />}
      <button type="button" className="button button-secondary" onClick={onRestart}>重新規劃</button>
    </div>
  )
}
