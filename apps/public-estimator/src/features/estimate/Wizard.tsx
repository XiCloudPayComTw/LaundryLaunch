import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { evaluateEstimate, recommendEquipment } from '@laundrylaunch/estimate-core'
import type { EquipmentSelection, EstimateInput, EstimateResult, Shape } from '@laundrylaunch/estimate-core'
import { publicConfig } from '../../../release'
import { Contact, liveConfiguration } from '../../components/ApprovedAssets'
import { Icon } from '../../components/Icons'
import { areaSource, counties, districtsByCounty, isCounty, isDistrict, islands } from './areas'
import { connectionNames, copy, decorationInfo, gasNames, shapeInfo, stageFor, stages, waterInfo } from './content'
import {
  connections, decorations, equipmentTotal, gases, isArea, MAX_EQUIPMENT_UNITS, parseSavedDraft,
  reachableStep, serializeDraft, shapes, stepComplete, stepsFor, STORAGE_KEY, toEstimateInput, towerLocations,
} from './draft'
import type { Answers, SavedDraft, Step } from './draft'
import { Choice, EquipmentControls, SelectQuestion } from './QuestionControls'
import { EstimateResultPanel, SelectionSummary } from './Summary'

const models = publicConfig.equipment
const enabledIds = new Set(models.filter((item) => item.enabled).map((item) => item.id))
const transitionMs = 250

type Direction = 'next' | 'back'
type Flow = { step: Step; answers: Answers; direction: Direction }
const freshFlow = (): Flow => ({ step: 'county', answers: {}, direction: 'next' })

const readLocal = (): { loaded: SavedDraft | null; inaccessible: boolean; invalidRaw: string | null } => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const loaded = parseSavedDraft(raw, enabledIds)
    return { loaded, inaccessible: false, invalidRaw: loaded ? null : raw }
  } catch {
    return { loaded: null, inaccessible: true, invalidRaw: null }
  }
}

const resultFor = (input: EstimateInput): { result: EstimateResult; selection: EquipmentSelection } => {
  if (input.mode === 'manual') return { result: evaluateEstimate(input, publicConfig), selection: input.equipment }
  if (liveConfiguration) {
    const recommendation = recommendEquipment(input, publicConfig)
    if (recommendation.status === 'ready' && recommendation.equipment?.length) {
      const result = evaluateEstimate({ ...input, equipment: recommendation.equipment }, publicConfig)
      return { result, selection: result.status === 'ready' ? recommendation.equipment : [] }
    }
    return {
      result: { status: recommendation.status, reasons: recommendation.reasons, warnings: [], range: null, counts: null, space: null },
      selection: [],
    }
  }
  return { result: evaluateEstimate(input, publicConfig), selection: [] }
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
  const { step, answers, direction } = flow
  const [areaText, setAreaText] = useState('')
  const [areaError, setAreaError] = useState('')
  const [updatedConfig, setUpdatedConfig] = useState(false)
  const [reviewEditing, setReviewEditing] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const guard = useRef(false)
  const timer = useRef<number | null>(null)
  const activeSteps = stepsFor(answers)
  const index = activeSteps.indexOf(step)
  const input = useMemo(() => toEstimateInput(answers), [answers])
  const output = useMemo(() => (
    step === 'result' && input ? resultFor(input) : null
  ), [step, input])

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
    heading.current?.focus({ preventScroll: true })
  }, [step, resume])

  const persist = (nextStep: Step, nextAnswers: Answers) => {
    if (!nextAnswers.county) return
    try { localStorage.setItem(STORAGE_KEY, serializeDraft(nextStep, nextAnswers, publicConfig.configVersion)) }
    catch { setStorageFailed(true) }
  }

  const go = (target: Step, nextAnswers: Answers, nextDirection: Direction = 'next') => {
    if (guard.current) return
    const safeStep = reachableStep(target, nextAnswers)
    guard.current = true
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      guard.current = false
      timer.current = null
    }, transitionMs)
    setAreaError('')
    if (safeStep === 'area') setAreaText(nextAnswers.areaPing?.toString() ?? '')
    setFlow({ step: safeStep, answers: nextAnswers, direction: nextDirection })
    persist(safeStep, nextAnswers)
  }

  const advance = (nextAnswers = answers) => {
    if (!stepComplete(step, nextAnswers)) return
    const active = stepsFor(nextAnswers)
    const next = active[active.indexOf(step) + 1]
    if (next) go(next, nextAnswers)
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
    setAreaError('')
    setAreaText('')
    setFlow(freshFlow())
  }

  const resumeDraft = () => {
    if (!resume) return
    const { step: savedStep, answers: savedAnswers, configVersion } = resume
    setUpdatedConfig(configVersion !== publicConfig.configVersion)
    setAreaText(savedAnswers.areaPing?.toString() ?? '')
    setFlow({ step: savedStep, answers: savedAnswers, direction: 'next' })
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
    setFlow({ ...flow, answers: nextAnswers })
    persist(step, nextAnswers)
  }

  const chooseCounty = (county: string) => {
    if (!isCounty(county)) return
    const next = { ...answers, county }
    if (!isDistrict(county, next.district)) delete next.district
    advance(next)
  }

  const submitArea = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (guard.current) return
    const value = areaText.trim() ? Number(areaText.trim()) : NaN
    if (!isArea(value)) {
      setAreaError(Number.isFinite(value) ? '本流程僅適用 20–100 坪的一樓店面；其他條件需人工評估。' : '請輸入有效坪數。')
      return
    }
    advance({ ...answers, areaPing: value })
  }

  const question = (): ReactNode => {
    switch (step) {
      case 'county':
        return <>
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
        return (
          <form className="area-form" onSubmit={submitArea} noValidate>
            <label htmlFor="area-ping">實際可使用坪數</label>
            <div className="number-wrap">
              <input id="area-ping" type="number" inputMode="decimal" autoComplete="off" min={20} max={100} step="any"
                value={areaText} onChange={(event) => { setAreaText(event.currentTarget.value); setAreaError('') }}
                aria-invalid={Boolean(areaError)} aria-describedby={areaError ? 'area-error' : 'area-hint'}
                placeholder="例：30" />
              <span aria-hidden="true">坪</span>
            </div>
            <p id="area-hint" className="muted">20–100 坪，不必填寫長寬。</p>
            {areaError && <p className="form-error" role="alert" id="area-error">{areaError}</p>}
            {areaError && areaText && Number.isFinite(Number(areaText)) && !isArea(Number(areaText)) && <Contact />}
            <button type="submit" className="button button-primary">繼續 <Icon name="arrow" /></button>
          </form>
        )
      case 'shape':
        return <div className="choice-grid shape-grid">
          {shapes.map((shape) => <Choice key={shape}
            title={shapeInfo[shape].title} detail={'約 ' + shape} icon={<ShapePreview shape={shape} />}
            selected={shape === answers.shape} onChoose={() => advance({ ...answers, shape })} />)}
        </div>
      case 'gas':
        return <div className="choice-grid">
          {gases.map((gas) => <Choice key={gas} title={gasNames[gas]}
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
        return <div className="choice-grid">
          {towerLocations.map((location) => <Choice key={location}
            title={waterInfo[location].name} detail={waterInfo[location].detail}
            selected={location === answers.waterTowerLocation}
            onChoose={() => advance({ ...answers, waterTowerLocation: location })} />)}
        </div>
      case 'mode':
        return <div className="choice-grid">
          <Choice title="智慧推薦一組" detail={liveConfiguration ? '根據選定的條件，先檢查相容性及可用空間。'
            : '未核實設備與必要設施資料時，不提供假建議。'}
            selected={answers.mode === 'recommended'} onChoose={() => advance({ ...answers, mode: 'recommended' })} />
          <Choice title="自行選擇設備" detail="按機型選擇實體台數。尚未確認的資料僅作需求記錄。"
            selected={answers.mode === 'manual'} onChoose={() => advance({ ...answers, mode: 'manual' })} />
        </div>
      case 'equipment':
        return answers.mode === 'manual'
          ? <EquipmentControls equipment={models} selection={answers.equipment ?? []} update={updateEquipment} next={() => advance()} />
          : <div className="soft-panel">
              <h3>{liveConfiguration ? '已選智慧推薦' : '推薦資料待確認'}</h3>
              <p>{liveConfiguration ? '完成風格與需求確認後，再嘗試產生一組符合基本條件的設備建議。'
                : '目前沒有足夠的已核實規格來推薦配置。您仍可檢視需求摘要，或改為手動登記。'}</p>
              <div className="button-row">
                <button type="button" className="button button-primary" onClick={() => advance()}>繼續 <Icon name="arrow" /></button>
                <button type="button" className="button button-secondary" onClick={() => go('mode', answers, 'back')}>改為手動選擇</button>
              </div>
            </div>
      case 'decoration':
        return <div className="choice-grid">
          {decorations.map((decoration) => <Choice key={decoration} title={decoration + '｜' + decorationInfo[decoration].name}
            detail={decorationInfo[decoration].detail} selected={decoration === answers.decoration}
            onChoose={() => {
              if (!guard.current) setReviewEditing(false)
              advance({ ...answers, decoration })
            }} />)}
        </div>
      case 'confirm':
        return input && <>
          <SelectionSummary input={input} models={models} onEdit={edit} />
          {!liveConfiguration && <p className="note">本版不顯示正式金額，僅檢視所選條件與估價狀態。</p>}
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
      <div key={step} className={'wizard-content step-' + direction}>
        <div className="question-heading">
          <p className="eyebrow">{'0' + (stageFor[step] + 1)} / {stages[stageFor[step]]}</p>
          <h1 id="question-title" tabIndex={-1} ref={heading}>{copy[step][0]}</h1>
          <p>{copy[step][1]}</p>
        </div>
        <section className="question-control" aria-labelledby="question-title">{question()}</section>
        {reviewEditing && step !== 'confirm' && step !== 'result' && input && (
          <button type="button" className="text-button review-jump"
            onClick={() => { if (!guard.current) { setReviewEditing(false); go('confirm', answers) } }}>
            保留目前選擇，返回確認
          </button>
        )}
      </div>
    </main>
  )
}
