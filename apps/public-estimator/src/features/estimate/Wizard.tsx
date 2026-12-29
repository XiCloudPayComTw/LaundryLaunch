import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { evaluateEstimate, RETIRED_MODEL_IDS } from '@laundrylaunch/estimate-core'
import type { EquipmentSelection, EstimateInput, EstimateResult, Shape } from '@laundrylaunch/estimate-core'
import { publicConfig } from '../../../release'
import { Contact, liveConfiguration } from '../../components/ApprovedAssets'
import { Icon } from '../../components/Icons'
import { AccessibleSelect } from '../../components/AccessibleSelect'
import { focusNavigationTarget } from '../../components/focus'
import { FinishConcept } from './ConceptVisuals'
import { areaSource, counties, districtsByCounty, isCounty, isDistrict, islands } from './areas'
import { connectionNames, copy, decorationInfo, gasNames, shapeInfo, stageFor, stages, waterInfo } from './content'
import {
  areaChoices, catalogReviewStep, connections, decorations, equipmentTotal, gases, isArea, MAX_EQUIPMENT_UNITS, parseSavedDraft,
  serializeDraft, shapes, stepComplete, stepsFor, STORAGE_KEY, toEstimateInput, towerLocations,
} from './draft'
import type { Answers, SavedDraft, Step } from './draft'
import { Choice, EquipmentControls, SelectQuestion } from './QuestionControls'
import { EstimateResultPanel, SelectionSummary } from './Summary'
import { createWizardPreflightCache, guardedStep, preflightSignature } from './preflight'
import type { WizardPreflight } from './preflight'

const models = publicConfig.equipment
const retiredIds = new Set<string>(RETIRED_MODEL_IDS)
const enabledIds = new Set(models.filter((item) => item.enabled && !retiredIds.has(item.id)).map((item) => item.id))
const transitionMs = 250
const areaItems = [
  ...areaChoices.map((area) => ({ value: String(area), label: area + ' 坪' })),
  { value: 'outside', label: '不在 20–100 坪範圍內／需人工諮詢' },
]

type Direction = 'next' | 'back'
type Flow = { step: Step; answers: Answers; direction: Direction }
const freshFlow = (): Flow => ({ step: 'county', answers: {}, direction: 'next' })

const CatalogNotice = () => <p className="note storage-note" role="status" data-qa="catalog-migration">
  設備清單已更新。已移除不再適用的機型，不會自動替換；其他條件和仍適用的台數已保留，請重新確認設備。
</p>

const readLocal = (): { loaded: SavedDraft | null; inaccessible: boolean; invalidRaw: string | null } => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const loaded = parseSavedDraft(raw, enabledIds)
    return { loaded, inaccessible: false, invalidRaw: loaded ? null : raw }
  } catch {
    return { loaded: null, inaccessible: true, invalidRaw: null }
  }
}

const resultFor = (input: EstimateInput, check: WizardPreflight): { result: EstimateResult; selection: EquipmentSelection } => {
  const selection = input.mode === 'manual' ? input.equipment : check.candidate ?? []
  if (check.status !== 'ready') {
    return {
      result: { status: check.status, reasons: check.reasons, warnings: check.suggestions,
        range: null, counts: check.counts, space: check.space },
      selection: input.mode === 'manual' ? input.equipment : [],
    }
  }
  return { result: evaluateEstimate({ ...input, equipment: selection }, publicConfig), selection }
}

const Progress = ({ step }: { step: Step }) => {
  const current = stageFor[step]
  return (
    <div className="progress-block">
      <div className="progress-caption">
        <span>步驟 {current + 1}／{stages.length}</span><strong>{stages[current]}</strong>
      </div>
      <ol className="progress-segments" aria-label="規劃進度">
        {stages.map((label, index) =>
          <li key={label} aria-current={index === current ? 'step' : undefined}
            data-state={index === current ? 'current' : index < current ? 'done' : 'later'}>
            <span className="visually-hidden">{label}{index < current ? '，已完成' : ''}</span>
          </li>)}
      </ol>
    </div>
  )
}

const ShapePreview = ({ shape }: { shape: Shape }) => (
  <span className="shape-preview" style={{ '--ratio': shapeInfo[shape].ratio } as CSSProperties}>
    <span /><span /><span />
  </span>
)

export const Wizard = () => {
  const [initial] = useState(readLocal)
  const [resume, setResume] = useState(initial.loaded)
  const [storageFailed, setStorageFailed] = useState(initial.inaccessible)
  const [flow, setFlow] = useState(freshFlow)
  const { answers, direction } = flow
  const [outsideArea, setOutsideArea] = useState(false)
  const [pendingAccepted, setPendingAccepted] = useState<string | null>(null)
  const [equipmentReview, setEquipmentReview] = useState(false)
  const [checkEquipment] = useState(() => createWizardPreflightCache())
  const signature = preflightSignature(answers, publicConfig)
  const step = useMemo(() => guardedStep(catalogReviewStep(flow.step, equipmentReview), answers, publicConfig,
    pendingAccepted === signature, checkEquipment), [flow.step, equipmentReview, answers, pendingAccepted, signature, checkEquipment])
  const preflight = useMemo(() => checkEquipment(answers, publicConfig), [answers, checkEquipment])

  const [updatedConfig, setUpdatedConfig] = useState(false)
  const [reviewEditing, setReviewEditing] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const guard = useRef(false)
  const timer = useRef<number | null>(null)
  const activeSteps = stepsFor(answers)
  const index = activeSteps.indexOf(step)
  const input = useMemo(() => toEstimateInput(answers), [answers])
  const output = useMemo(() => (
    step === 'result' && input ? resultFor(input, preflight) : null
  ), [step, input, preflight])

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    guard.current = false
  }, [])

  useEffect(() => {
    if (initial.invalidRaw === null) return
    try {
      // Avoid removing a draft a second tab replaced after the initial read.
      if (localStorage.getItem(STORAGE_KEY) === initial.invalidRaw) localStorage.removeItem(STORAGE_KEY)
    } catch {
      setStorageFailed(true)
    }
  }, [initial.invalidRaw])

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 })
    focusNavigationTarget(heading.current)
  }, [step, resume])

  const persist = (nextStep: Step, nextAnswers: Answers, requireReview = equipmentReview) => {
    if (!nextAnswers.county) return
    try { localStorage.setItem(STORAGE_KEY, serializeDraft(nextStep, nextAnswers, publicConfig.configVersion, Date.now(), requireReview)) }
    catch { setStorageFailed(true) }
  }

  const go = (target: Step, nextAnswers: Answers, nextDirection: Direction = 'next', acceptPending = false, confirmCatalog = false) => {
    if (guard.current) return
    const nextSignature = preflightSignature(nextAnswers, publicConfig)
    const safeStep = guardedStep(catalogReviewStep(target, equipmentReview && !confirmCatalog), nextAnswers, publicConfig,
      acceptPending || pendingAccepted === nextSignature, checkEquipment)
    const needsReview = equipmentReview && !(confirmCatalog && safeStep === 'decoration')
    if (needsReview !== equipmentReview) setEquipmentReview(needsReview)
    if (acceptPending && safeStep !== 'equipment') setPendingAccepted(nextSignature)
    guard.current = true
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      guard.current = false
      timer.current = null
    }, transitionMs)
    setOutsideArea(false)
    setFlow({ step: safeStep, answers: nextAnswers, direction: nextDirection })
    persist(safeStep, nextAnswers, needsReview)
  }

  const advance = (nextAnswers = answers, acceptPending = false) => {
    if (!stepComplete(step, nextAnswers)) return
    const active = stepsFor(nextAnswers)
    const next = active[active.indexOf(step) + 1]
    if (next) go(next, nextAnswers, 'next', acceptPending, step === 'equipment')
  }

  const goBack = () => {
    if (index > 0) go(activeSteps[index - 1], answers, 'back')
  }

  const edit = (target: Step) => {
    if (guard.current) return
    setReviewEditing(true)
    go(target, answers, 'back')
  }

  const restart = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    guard.current = false
    try { localStorage.removeItem(STORAGE_KEY) } catch { setStorageFailed(true) }
    setResume(null)
    setReviewEditing(false)
    setUpdatedConfig(false)
    setOutsideArea(false)
    setPendingAccepted(null)
    setEquipmentReview(false)
    setFlow(freshFlow())
  }

  const resumeDraft = () => {
    if (!resume) return
    const { step: savedStep, answers: savedAnswers, configVersion, equipmentReviewRequired } = resume
    setUpdatedConfig(configVersion !== publicConfig.configVersion)
    setPendingAccepted(null)
    const needsReview = equipmentReviewRequired === true
    setEquipmentReview(needsReview)
    const safeStep = guardedStep(catalogReviewStep(savedStep, needsReview), savedAnswers, publicConfig, false, checkEquipment)
    setFlow({ step: safeStep, answers: savedAnswers, direction: 'next' })
    persist(safeStep, savedAnswers, needsReview)
    setResume(null)
  }

  const updateEquipment = (id: string, delta: 1 | -1) => {
    if (guard.current || !enabledIds.has(id)) return
    const previous = answers.equipment ?? []
    const old = previous.find((item) => item.id === id)?.quantity ?? 0
    const updated = old + delta
    if (updated < 0 || equipmentTotal(previous) + delta > MAX_EQUIPMENT_UNITS) return
    const equipment = previous.filter((item) => item.id !== id)
    if (updated > 0) equipment.push({ id, quantity: updated })
    equipment.sort((a, b) => a.id.localeCompare(b.id))
    const nextAnswers = { ...answers, equipment }
    setFlow({ ...flow, step, answers: nextAnswers })
    persist(step, nextAnswers)
  }

  const chooseCounty = (county: string) => {
    if (!isCounty(county)) return
    const next = { ...answers, county }
    if (!isDistrict(county, next.district)) delete next.district
    advance(next)
  }

  const chooseArea = (value: string) => {
    if (guard.current) return
    if (value === 'outside') {
      setOutsideArea(true)
      const nextAnswers = { ...answers }
      delete nextAnswers.areaPing
      setFlow({ ...flow, step: 'area', answers: nextAnswers })
      persist('area', nextAnswers)
      return
    }
    const areaPing = Number(value)
    if (!isArea(areaPing)) return
    advance({ ...answers, areaPing })
  }

  const preflightNotice = () => preflight.status === 'ready'
    ? <p className="note" data-preflight="ready">{answers.mode === 'recommended' && !preflight.candidate
      ? '目前至少有一組候選通過初步尺寸及能源檢查；完整推薦仍須確認，不等於現場可施工。'
      : '目前符合初步尺寸及能源檢查，並不等於現場可施工確認。'}</p>
    : <div className="soft-panel preflight-note" data-preflight={preflight.status} role={preflight.status === 'invalid' ? 'alert' : 'status'}>
        <h3>{preflight.status === 'invalid' ? '目前配置無法通過初步檢查' : '配置資料待確認'}</h3>
        {preflight.status === 'pending' ? <>
          <p>還不能確認配置或價格，可先保留需求。核對設備尺寸、維修清距、能源及設施資料後，再檢查相容性。</p>
          {preflight.reasons.length > 0 && <details className="preflight-details">
            <summary>查看待確認項目（{preflight.reasons.length}）</summary>
            <ul>{preflight.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>
          </details>}
        </> : <ul>{preflight.reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>}
        {preflight.status === 'invalid' && preflight.suggestions.length > 0 && (
          <ul>{preflight.suggestions.map((suggestion, index) => <li key={index}>{suggestion}</li>)}</ul>
        )}
        {preflight.status === 'invalid' && <>
          <p>請減少或調整機型、增加可用坪數、修改店面比例或工程條件，再重新檢查。</p>
          <div className="button-row">
            <button type="button" className="button button-secondary" onClick={() => go('area', answers, 'back')}>修改坪數</button>
            <button type="button" className="button button-secondary" onClick={() => go('shape', answers, 'back')}>修改形狀</button>
            <button type="button" className="button button-secondary" onClick={() => go('mode', answers, 'back')}>調整設備方式</button>
            <button type="button" className="button button-secondary" onClick={() => go('gas', answers, 'back')}>修改工程條件</button>
          </div><Contact />
        </>}
      </div>

  const question = (): ReactNode => {
    switch (step) {
      case 'county':
        return <>
          <p className="note first-floor-guide"><strong>適用一樓店面</strong> · 實際可使用面積 20–100 坪。其他樓層不適用自動估價，超出範圍須人工評估。</p>
          <SelectQuestion id="county" label="縣市" items={counties} value={answers.county} onChoose={chooseCounty} />
          <p className="source-note">行政區資料：<a href={areaSource} target="_blank" rel="noopener noreferrer">內政部國土測繪中心（114 年 3 月版）</a></p>
        </>
      case 'district':
        return <>
          <SelectQuestion id="district" label="鄉鎮市區" items={districtsByCounty[answers.county ?? ''] ?? []}
            value={answers.district} onChoose={(district) => {
              if (isDistrict(answers.county, district)) advance({ ...answers, district })
            }} />
          {answers.county && islands.has(answers.county) && <p className="note">離島工程須人工評估；仍可先整理需求。</p>}
        </>
      case 'area':
        return <div className="select-question">
          <AccessibleSelect id="area-ping" label="實際可使用坪數" items={areaItems}
            value={outsideArea ? 'outside' : answers.areaPing?.toString()} placeholder="請選擇坪數"
            describedBy="area-hint" onChoose={chooseArea} />
          <p id="area-hint" className="muted">20–100 坪，每 1 坪一個選項，不必填寫長寬。</p>
          {outsideArea ? <><p className="note" role="status">超出適用範圍須人工諮詢，不提供自動估價。</p><Contact /></>
            : answers.areaPing !== undefined && <button type="button" className="button button-primary"
              onClick={() => chooseArea(String(answers.areaPing))}>沿用 {answers.areaPing} 坪 <Icon name="arrow" /></button>}
        </div>
      case 'shape':
        return <div className="choice-grid shape-grid">
          {shapes.map((shape) => <Choice key={shape}
            title={shapeInfo[shape].title} detail={'約 ' + shape} icon={<ShapePreview shape={shape} />}
            selected={shape === answers.shape} onChoose={() => advance({ ...answers, shape })} />)}
        </div>
      case 'gas':
        return <div className="choice-grid visual-choice-grid">
          {gases.map((gas) => <Choice key={gas} title={gasNames[gas]}
            icon={<Icon name={gas === 'natural' ? 'flame' : 'tank'} size={30} />}
            detail={gas === 'natural' ? '下一題確認接管狀況。' : '桶裝供應，實際設置方式另與專業人員確認。'}
            selected={gas === answers.gas} onChoose={() => {
              const next = { ...answers, gas }
              if (gas === 'lpg') next.naturalGasConnection = null
              else if (answers.gas !== gas) delete next.naturalGasConnection
              advance(next)
            }} />)}
        </div>
      case 'connection':
        return <div className="choice-grid">
          {connections.map((value) => <Choice key={value} title={connectionNames[value]}
            selected={value === answers.naturalGasConnection}
            onChoose={() => advance({ ...answers, naturalGasConnection: value })} />)}
        </div>
      case 'tower':
        return <div className="choice-grid visual-choice-grid">
          {towerLocations.map((location) => <Choice key={location}
            title={waterInfo[location].name} detail={waterInfo[location].detail}
            icon={<Icon name="tank" size={30} />}
            selected={location === answers.waterTowerLocation}
            onChoose={() => advance({ ...answers, waterTowerLocation: location })} />)}
        </div>
      case 'mode':
        return <div className="choice-grid">
          <Choice title="智慧推薦一組" detail={liveConfiguration ? '根據選定的條件，先檢查相容性及可用空間。'
            : '先記錄推薦需求；設備規格齊全後，才會產生配置建議。'}
            selected={answers.mode === 'recommended'} onChoose={() => advance({ ...answers, mode: 'recommended' })} />
          <Choice title="自行選擇設備" detail="按機型選擇實體台數。尚未確認的資料僅作需求記錄。"
            selected={answers.mode === 'manual'} onChoose={() => advance({ ...answers, mode: 'manual' })} />
        </div>
      case 'equipment':
        return answers.mode === 'manual'
          ? <EquipmentControls equipment={models} selection={answers.equipment ?? []} update={updateEquipment}
              blocked={preflight.status === 'invalid'} pending={preflight.status === 'pending'} notice={preflightNotice()}
              next={() => advance(answers, preflight.status === 'pending')} />
          : <div className="soft-panel">
              <h3>智慧推薦需求</h3>
              <p>{liveConfiguration ? '完成風格與需求確認後，再嘗試產生一組符合基本條件的設備建議。'
                : '目前缺少已核實的設備與必要設施規格。可先保留推薦需求，或手動登記機型與台數。'}</p>
              {preflightNotice()}
              <div className="button-row">
                <button type="button" className="button button-primary" disabled={preflight.status === 'invalid'}
                  onClick={() => advance(answers, preflight.status === 'pending')}>
                  {preflight.status === 'pending' ? '僅保留非正式需求' : '繼續'} <Icon name="arrow" />
                </button>
                <button type="button" className="button button-secondary" onClick={() => go('mode', answers, 'back')}>改為手動選擇</button>
              </div>
            </div>
      case 'decoration':
        return <div className="choice-grid decor-grid">
          {decorations.map((decoration) => <Choice key={decoration} title={decoration + '｜' + decorationInfo[decoration].name}
            icon={<FinishConcept scheme={decoration} />}
            detail={decorationInfo[decoration].detail} selected={decoration === answers.decoration}
            onChoose={() => {
              if (!guard.current) setReviewEditing(false)
              advance({ ...answers, decoration })
            }} />)}
        </div>
      case 'confirm':
        return input && <>
          <SelectionSummary input={input} models={models} onEdit={edit} />
          {(preflight.status === 'pending' || !liveConfiguration) && <p className="muted">下一頁可匯出需求摘要；設備配置仍須核對。</p>}
          <button type="button" className="button button-primary" onClick={() => advance()}>檢視規劃結果 <Icon name="arrow" /></button>
        </>
      case 'result':
        return input && <EstimateResultPanel input={input} models={models} onEdit={edit}
          selection={output?.selection ?? []} result={output?.result ?? null} onRestart={restart} />
    }
  }

  if (resume) {
    return (
      <main id="main-content" tabIndex={-1} className="site-width simple-page resume-page" data-step="resume">
        <Link to="/" className="back-button"><Icon name="back" /> 返回首頁</Link>
        <p className="eyebrow">YOUR LOCAL DRAFT</p>
        <h1 tabIndex={-1} ref={heading}>繼續上次的規劃？</h1>
        <p>僅在這個瀏覽器保存選擇，30 天內可接續，估價會用目前有效設定重新判斷。</p>
        {resume.equipmentReviewRequired && <CatalogNotice />}
        <div className="button-row">
          <button type="button" className="button button-primary" data-qa="resume-draft" onClick={resumeDraft}>
            繼續上次進度 <Icon name="arrow" />
          </button>
          <button type="button" className="button button-secondary" data-qa="restart-draft" onClick={restart}>重新開始</button>
        </div>
      </main>
    )
  }

  return (
    <main id="main-content" tabIndex={-1} className="site-width wizard" data-step={step}>
      <div className="wizard-controls">
        {index === 0
          ? <Link to="/" className="back-button" data-qa="wizard-back"><Icon name="back" /> 返回首頁</Link>
          : <button type="button" className="back-button" data-qa="wizard-back" onClick={goBack}><Icon name="back" /> 返回上一題</button>}
        <Progress step={step} />
      </div>
      {storageFailed && <p className="note storage-note" role="status">此瀏覽器無法保存進度；本次仍可使用，關閉或重新整理後可能遺失。</p>}
      {updatedConfig && <p className="note storage-note" role="status">估價設定已更新。您可保留條件，結果會用目前設定重新判斷。</p>}
      {equipmentReview && <CatalogNotice />}
      <div key={step} className={'wizard-content step-' + direction}>
        <div className="question-heading">
          <h1 id="question-title" tabIndex={-1} ref={heading}>{(step === 'confirm' || step === 'result') && preflight.status === 'pending'
            ? '非正式需求摘要' : copy[step][0]}</h1>
          <p>{copy[step][1]}</p>
        </div>
        <section className="question-control" aria-labelledby="question-title">{question()}</section>
        {reviewEditing && !equipmentReview && step !== 'confirm' && step !== 'result' && input && (
          <button type="button" className="text-button review-jump"
            onClick={() => { if (!guard.current) { setReviewEditing(false); go('confirm', answers) } }}>
            保留目前選擇，重新檢查後返回確認
          </button>
        )}
      </div>
    </main>
  )
}
