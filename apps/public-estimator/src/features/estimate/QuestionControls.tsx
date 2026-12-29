import type { ReactNode } from 'react'
import type { Equipment, EquipmentKind, EquipmentSelection } from '@laundrylaunch/estimate-core'
import { Icon } from '../../components/Icons'
import { liveConfiguration, localAsset } from '../../components/ApprovedAssets'
import { equipmentTotal, MAX_EQUIPMENT_UNITS } from './draft'

type ChoiceProps = {
  title: string
  detail?: string
  icon?: ReactNode
  selected?: boolean
  onChoose: () => void
}
export const Choice = ({ title, detail, icon, selected = false, onChoose }: ChoiceProps) => (
  <button className="choice" type="button" aria-pressed={selected} onClick={onChoose}>
    {icon && <span className="choice-illustration" aria-hidden="true">{icon}</span>}
    <span className="choice-copy">
      <strong>{title}</strong>
      {detail && <span>{detail}</span>}
    </span>
    <span className="choice-indicator"><Icon name={selected ? 'check' : 'arrow'} size={19} /></span>
  </button>
)

export const SelectQuestion = ({ id, label, items, value, onChoose }: {
  id: string
  label: string
  items: readonly string[]
  value: string | undefined
  onChoose: (choice: string) => void
}) => (
  <div className="select-question">
    <label htmlFor={id}>{label}</label>
    <div className="select-wrap">
      <select id={id} className="form-select" value={value ?? ''} onChange={(event) => onChoose(event.currentTarget.value)}>
        <option value="" disabled>請選擇{label}</option>
        {items.map((item) => <option value={item} key={item}>{item}</option>)}
      </select>
      <span className="select-arrow"><Icon name="down" size={17} /></span>
    </div>
    {value && items.includes(value) && (
      <button type="button" className="button button-primary" onClick={() => onChoose(value)}>
        沿用{value} <Icon name="arrow" size={18} />
      </button>
    )}
  </div>
)

const groupedEquipment: { title: string; kinds: EquipmentKind[] }[] = [
  { title: '商用滾筒洗衣機', kinds: ['washer'] },
  { title: '商用烘衣機', kinds: ['dryer', 'stackDryer'] },
  { title: '下洗上烘設備', kinds: ['stackWasherDryer'] },
  { title: '洗脫烘一體設備', kinds: ['washerDryer'] },
]

const kindLabels: Record<EquipmentKind, string> = {
  washer: '單洗', dryer: '單層烘', stackDryer: '雙層烘', washerDryer: '洗烘共用槽', stackWasherDryer: '下洗上烘',
}

export const equipmentCapacity = (item: Equipment | undefined): string | null => {
  if (!item || !liveConfiguration || item.verification !== 'verified') return null
  const parts = []
  if (item.washKg !== null) parts.push('洗 ' + item.washKg + ' kg')
  if (item.dryKg !== null) parts.push('烘 ' + item.dryKg + ' kg' + (item.kind === 'stackDryer' ? ' × 2' : ''))
  return parts.length ? parts.join('／') : null
}

export const EquipmentControls = ({ equipment, selection, update, next, blocked, pending, notice }: {
  equipment: Equipment[]
  selection: EquipmentSelection
  update: (id: string, delta: 1 | -1) => void
  next: () => void
  blocked: boolean
  pending: boolean
  notice: ReactNode
}) => {
  const total = equipmentTotal(selection)
  return (
    <div className="equipment-controls">
      {groupedEquipment.map(({ title, kinds }) => {
        const models = equipment.filter((item) => item.enabled && kinds.includes(item.kind))
        return models.length > 0 && (
          <section className="equipment-group" key={title}>
            <h3>{title}</h3>
            <ul className="equipment-list">
              {models.map((item) => {
                const count = selection.find((line) => line.id === item.id)?.quantity ?? 0
                const photo = liveConfiguration && item.photoVerified ? localAsset(item.photo) : null
                return (
                  <li key={item.id} className="equipment-item" data-selected={count > 0 ? 'true' : undefined}>
                    {photo
                      ? <img className="equipment-visual" src={photo} alt={item.brand + ' ' + item.model} loading="lazy" />
                      : <span className="equipment-visual placeholder-machine" role="img" aria-label="無正式機型照片，僅示意圖">
                          <Icon name="machine" size={22} />
                          <span aria-hidden="true">示意</span>
                        </span>}
                    <div className="equipment-info">
                      <strong>{item.model}</strong>
                      <span>{item.brand}・{kindLabels[item.kind]}{item.verification === 'verified' ? '' : '（待核）'}</span>
                      <span>{equipmentCapacity(item) ?? '規格待確認'}</span>
                    </div>
                    <div className="quantity-controls" role="group" aria-label={item.model + ' 數量'}>
                      <button type="button" aria-label={'減少 ' + item.model} onClick={() => update(item.id, -1)}
                        disabled={count < 1}>−</button>
                      <output aria-label={item.model + ' 已選 ' + count + ' 台'}>{count}</output>
                      <button type="button" aria-label={'增加 ' + item.model} onClick={() => update(item.id, 1)}
                        disabled={total >= MAX_EQUIPMENT_UNITS}>＋</button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {notice}
      <div className="equipment-next">
        <p aria-live="polite">已選 <strong>{total}</strong> 台實體機組</p>
        <button type="button" className="button button-primary" disabled={!total || blocked} onClick={next}>
          {pending ? '僅保留非正式需求' : '確認設備數量'} <Icon name="arrow" />
        </button>
      </div>
    </div>
  )
}
