import type { Decoration, EquipmentKind } from '@laundrylaunch/estimate-core'

const twoDoors = new Set<EquipmentKind>(['stackDryer', 'stackWasherDryer'])

/** Line drawings denote categories, not actual model proportions or details. */
export const EquipmentConcept = ({ kind }: { kind: EquipmentKind }) => (
  <span className="equipment-visual equipment-concept" role="img" aria-label="設備類別示意，非實品照片">
    <svg viewBox="0 0 40 40" width="35" height="35" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true">
      <path d="M6 36.5h28" opacity=".45" />
      <rect x={twoDoors.has(kind) ? 11 : 8} y="5" width={twoDoors.has(kind) ? 18 : 24} height="29" rx="2" />
      <path d="M14 9.5h2m5 0h5" />
      {twoDoors.has(kind) ? <><circle cx="20" cy="16.25" r="4" /><path d="M11 22h18" /><circle cx="20" cy="27.75" r="4" /></>
        : <><circle cx="20" cy="22.5" r="7" /><circle cx="20" cy="22.5" r="4.6" /></>}
    </svg>
    <span aria-hidden="true">類別示意</span>
  </span>
)

/** Material silhouettes only: not photographs, actual finishes or approved deliverables. */
export const FinishConcept = ({ scheme }: { scheme: Decoration }) => (
  <span className={'finish-concept finish-concept--' + scheme} aria-hidden="true">
    <span className="finish-arch" />
    <span className="finish-detail" />
    <span className="finish-glow" />
    <span className="finish-samples"><i /><i /><i /></span>
    <span className="finish-caption">材質意象 · 概念示意</span>
  </span>
)
