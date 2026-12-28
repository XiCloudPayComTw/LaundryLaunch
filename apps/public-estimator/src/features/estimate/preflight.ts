import { configurationPreflight, recommendationPreflight, recommendEquipment } from '@laundrylaunch/estimate-core'
import type { EstimateConfig, EquipmentSelection } from '@laundrylaunch/estimate-core'
import { reachableStep, stepComplete, toEstimateInput } from './draft'
import type { Answers, Step } from './draft'

type CorePreflight = ReturnType<typeof configurationPreflight>
export type WizardPreflight = CorePreflight & { candidate: EquipmentSelection | null }
const pending = (reasons: string[]): WizardPreflight => ({
  status: 'pending', reasons, suggestions: [], counts: null, space: null, candidate: null,
})

/** Recompute from current choices. Do not infer feasibility from a price or a persisted verdict. */
export const equipmentPreflight = (answers: Answers, config: EstimateConfig): WizardPreflight => {
  const { areaPing, shape, gas, waterTowerLocation, naturalGasConnection } = answers
  if (areaPing === undefined || shape === undefined || gas === undefined || waterTowerLocation === undefined
    || !stepComplete('area', answers) || !stepComplete('shape', answers) || !stepComplete('connection', answers)) {
    return pending(['店面與工程條件尚未填完。'])
  }
  const site = { areaPing, shape, gas, waterTowerLocation, naturalGasConnection: gas === 'natural' ? naturalGasConnection ?? null : null }
  if (answers.mode === 'manual') {
    return { ...configurationPreflight({ ...site, equipment: answers.equipment ?? [] }, config), candidate: null }
  }
  // Candidate-only geometry search does not depend on region, decoration or pricing, nor reuse a prior manual list.
  if (answers.mode !== 'recommended') return pending(['尚未選擇設備方式。'])
  const input = toEstimateInput(answers)
  if (!input) return { ...recommendationPreflight(site, config), counts: null, space: null, candidate: null }
  // A real recommendation must pass independent preflight too; pricing is not considered until now.
  // The core already checks each candidate, so avoid a second bounded geometry sweep here.
  const recommendation = recommendEquipment(input, config)
  if ((recommendation.status === 'ready' || recommendation.status === 'test') && recommendation.equipment?.length) {
    const checked = configurationPreflight({ ...site, equipment: recommendation.equipment }, config)
    return { ...checked, candidate: recommendation.equipment }
  }
  if (recommendation.status === 'invalid') return {
    status: 'invalid', reasons: recommendation.reasons,
    suggestions: ['請調整設備組合、格局、坪數或能源條件後再重新檢查。'],
    counts: null, space: null, candidate: null,
  }
  return pending(recommendation.reasons.length ? recommendation.reasons : ['尚未取得可核實的推薦組合。'])
}

export const preflightSignature = (answers: Answers, config: EstimateConfig): string =>
  JSON.stringify([config.configVersion, answers.county, answers.district, answers.areaPing, answers.shape, answers.gas,
    answers.naturalGasConnection, answers.waterTowerLocation, answers.mode,
    answers.mode === 'manual' ? answers.equipment : null])

/** Single-entry cache scoped to one wizard and the immutable, validated public config.
 * Artwork, focus, and navigation renders reuse the same geometry search; a changed
 * configuration reference/version or pricing-relevant decoration never reuses it. */
export const createWizardPreflightCache = (compute = equipmentPreflight): typeof equipmentPreflight => {
  let entry: { config: EstimateConfig; key: string; value: WizardPreflight } | undefined
  return (answers, config) => {
    const key = preflightSignature(answers, config) + '|' + (answers.mode === 'recommended' ? answers.decoration ?? '' : '')
    if (entry?.config === config && entry.key === key) return entry.value
    const value = compute(answers, config)
    entry = { config, key, value }
    return value
  }
}

/** Every navigation path (advance, back, edit/jump, resume and result render) uses the same guard.
 * Pending requires explicit per-choice-session acceptance; known invalid cannot be overridden. */
export const guardedStep = (target: Step, answers: Answers, config: EstimateConfig, acceptedPending = false,
  checkEquipment = equipmentPreflight): Step => {
  const safe = reachableStep(target, answers)
  if (safe !== 'decoration' && safe !== 'confirm' && safe !== 'result') return safe
  const check = checkEquipment(answers, config)
  return check.status === 'invalid' || (check.status === 'pending' && !acceptedPending) ? 'equipment' : safe
}
