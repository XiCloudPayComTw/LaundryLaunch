import type {
  Decoration, EquipmentSelection, EstimateInput, Gas, Shape, WaterTowerLocation,
} from '@laundrylaunch/estimate-core'
import { isCounty, isDistrict } from './areas'

export const STORAGE_KEY = 'laundrylaunch.estimate.v1'
export const INTRO_KEY = 'laundrylaunch.intro.v1'
export const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
export const MAX_EQUIPMENT_UNITS = 40
export const shapes = ['1:1', '1:1.5', '1:2', '1:3'] as const satisfies readonly Shape[]
export const gases = ['natural', 'lpg'] as const satisfies readonly Gas[]
export const connections = ['existing', 'unconnected', 'unknown'] as const
export const towerLocations = ['indoor', 'outdoor', 'roof'] as const satisfies readonly WaterTowerLocation[]
export const decorations = ['A', 'B', 'C'] as const satisfies readonly Decoration[]
export const modes = ['recommended', 'manual'] as const
export const allSteps = [
  'county', 'district', 'area', 'shape', 'gas', 'connection', 'tower',
  'mode', 'equipment', 'decoration', 'confirm', 'result',
] as const
export type Step = typeof allSteps[number]
export type Answers = Partial<Exclude<EstimateInput, null>>
export interface SavedDraft {
  schemaVersion: 1
  savedAt: number
  configVersion: string
  step: Step
  answers: Answers
  equipmentReviewRequired?: true
}

export const areaChoices = Array.from({ length: 81 }, (_, index) => index + 20)

export const isArea = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 20 && value <= 100

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isOneOf = <T extends string>(value: unknown, values: readonly T[]): value is T =>
  typeof value === 'string' && values.some((item) => item === value)

export const stepsFor = (answers: Answers): Step[] =>
  allSteps.filter((step) => !(step === 'connection' && answers.gas === 'lpg'))

export const equipmentTotal = (equipment: EquipmentSelection = []): number =>
  equipment.reduce((sum, unit) => sum + unit.quantity, 0)

export const validSelection = (value: unknown, modelIds: ReadonlySet<string>): value is EquipmentSelection => {
  if (!Array.isArray(value) || value.length > modelIds.size) return false
  const seen = new Set<string>()
  let total = 0
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== 'string' || !modelIds.has(item.id) || seen.has(item.id)
      || typeof item.quantity !== 'number' || !Number.isInteger(item.quantity) || item.quantity < 1
      || item.quantity > MAX_EQUIPMENT_UNITS) return false
    seen.add(item.id)
    total += item.quantity
  }
  return total <= MAX_EQUIPMENT_UNITS
}

export const stepComplete = (step: Step, answers: Answers): boolean => {
  switch (step) {
    case 'county': return isCounty(answers.county)
    case 'district': return isDistrict(answers.county, answers.district)
    case 'area': return isArea(answers.areaPing)
    case 'shape': return isOneOf(answers.shape, shapes)
    case 'gas': return isOneOf(answers.gas, gases)
    case 'connection': return answers.gas === 'lpg' || isOneOf(answers.naturalGasConnection, connections)
    case 'tower': return isOneOf(answers.waterTowerLocation, towerLocations)
    case 'mode': return isOneOf(answers.mode, modes)
    case 'equipment': return answers.mode === 'recommended' || equipmentTotal(answers.equipment) > 0
    case 'decoration': return isOneOf(answers.decoration, decorations)
    default: return true
  }
}

export const reachableStep = (step: Step, answers: Answers): Step => {
  const active = stepsFor(answers)
  const from = active.includes(step) ? step : 'tower'
  return active.slice(0, active.indexOf(from)).find((key) => !stepComplete(key, answers)) ?? from
}

/** A catalog change never turns an old selection into another product with the same quantity. */
export const catalogReviewStep = (step: Step, reviewRequired: boolean): Step =>
  reviewRequired && allSteps.indexOf(step) > allSteps.indexOf('equipment') ? 'equipment' : step

export const toEstimateInput = (answers: Answers): EstimateInput | null => {
  const { county, district, areaPing, shape, gas, naturalGasConnection, waterTowerLocation, decoration, mode } = answers
  if (!isCounty(county) || !isDistrict(county, district) || !isArea(areaPing)
    || !isOneOf(shape, shapes) || !isOneOf(gas, gases) || !isOneOf(waterTowerLocation, towerLocations)
    || !isOneOf(decoration, decorations) || !isOneOf(mode, modes)
    || (gas === 'natural' && !isOneOf(naturalGasConnection, connections))
    || !stepComplete('equipment', answers)) return null
  return {
    county, district, areaPing, shape, gas,
    naturalGasConnection: gas === 'natural' ? naturalGasConnection ?? null : null,
    waterTowerLocation, decoration, mode,
    equipment: mode === 'manual' ? answers.equipment ?? [] : [],
  }
}

export const serializeDraft = (step: Step, answers: Answers, configVersion: string, now = Date.now(), equipmentReviewRequired = false): string =>
  JSON.stringify({ schemaVersion: 1, savedAt: now, configVersion, step, answers,
    ...(equipmentReviewRequired ? { equipmentReviewRequired: true } : {}),
  } satisfies SavedDraft)

/** Parse unknown storage and rebuild only whitelisted fields; never persist prices, derived results or exact addresses. */
export const parseSavedDraft = (raw: string | null, modelIds: ReadonlySet<string>, now = Date.now()): SavedDraft | null => {
  if (!raw || raw.length > 8192) return null
  try {
    const payload: unknown = JSON.parse(raw)
    if (!isRecord(payload) || payload.schemaVersion !== 1 || !isOneOf(payload.step, allSteps)
      || typeof payload.savedAt !== 'number' || !Number.isFinite(payload.savedAt)
      || payload.savedAt < 0 || payload.savedAt > now || now - payload.savedAt >= MAX_AGE_MS
      || typeof payload.configVersion !== 'string' || !payload.configVersion || payload.configVersion.length > 128
      || !isRecord(payload.answers)) return null
    const a = payload.answers
    const answers: Answers = {}
    if (isCounty(a.county)) answers.county = a.county
    if (isDistrict(answers.county, a.district)) answers.district = a.district
    if (isArea(a.areaPing)) answers.areaPing = a.areaPing
    if (isOneOf(a.shape, shapes)) answers.shape = a.shape
    if (isOneOf(a.gas, gases)) answers.gas = a.gas
    if (answers.gas === 'natural' && isOneOf(a.naturalGasConnection, connections)) {
      answers.naturalGasConnection = a.naturalGasConnection
    } else if (answers.gas === 'lpg') answers.naturalGasConnection = null
    if (isOneOf(a.waterTowerLocation, towerLocations)) answers.waterTowerLocation = a.waterTowerLocation
    if (isOneOf(a.mode, modes)) answers.mode = a.mode
    let equipmentReviewRequired = payload.equipmentReviewRequired === true
    if (validSelection(a.equipment, modelIds)) {
      answers.equipment = a.equipment.map(({ id, quantity }) => ({ id, quantity }))
    } else if (Array.isArray(a.equipment) && a.equipment.length > 0) {
      equipmentReviewRequired = true
      // Retain only still-available selections. Unrecognized IDs are not aliases for new models.
      const retained = a.equipment.filter((row) => isRecord(row) && typeof row.id === 'string' && modelIds.has(row.id))
      if (retained.length && validSelection(retained, modelIds)) answers.equipment = retained.map(({ id, quantity }) => ({ id, quantity }))
    }
    if (isOneOf(a.decoration, decorations)) answers.decoration = a.decoration
    if (!answers.county) return null
    return {
      schemaVersion: 1, savedAt: payload.savedAt, configVersion: payload.configVersion,
      step: reachableStep(catalogReviewStep(payload.step, equipmentReviewRequired), answers), answers,
      ...(equipmentReviewRequired ? { equipmentReviewRequired: true } : {}),
    }
  } catch {
    return null
  }
}
