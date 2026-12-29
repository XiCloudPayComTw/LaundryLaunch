import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icons'

type SelectItem = string | { value: string; label: string }
type SelectProps = {
  id: string
  label: string
  items: readonly SelectItem[]
  value?: string
  placeholder?: string
  describedBy?: string
  onChoose: (choice: string) => void
}

const sheetMedia = '(max-width: 39.99rem), (max-width: 64rem) and (pointer: coarse) and (hover: none)'

const holdPageStill = (): (() => void) => {
  const { body } = document
  const app = document.getElementById('root')
  const x = window.scrollX
  const y = window.scrollY
  const previous = {
    position: body.style.position, top: body.style.top, left: body.style.left,
    width: body.style.width, overflow: body.style.overflow,
  }
  const previousInert = app?.inert ?? false
  Object.assign(body.style, { position: 'fixed', top: `-${y}px`, left: `-${x}px`, width: '100%', overflow: 'hidden' })
  if (app) app.inert = true
  return () => {
    if (app) app.inert = previousInert
    Object.assign(body.style, previous)
    window.scrollTo({ left: x, top: y, behavior: 'instant' })
  }
}

export const AccessibleSelect = ({ id, label, items, value, placeholder, describedBy, onChoose }: SelectProps) => {
  const [mobile, setMobile] = useState(() => window.matchMedia(sheetMedia).matches)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const openRef = useRef(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const listbox = useRef<HTMLDivElement>(null)
  const popover = useRef<HTMLDivElement>(null)
  const restoreFrame = useRef(0)
  const typeAhead = useRef({ term: '', time: 0 })
  const options = useMemo(() => items.map(item => typeof item === 'string' ? { value: item, label: item } : item), [items])
  const selected = options.findIndex(option => option.value === value)
  const labelId = `${id}-label`
  const valueId = `${id}-value`
  const listboxId = `${id}-listbox`
  const sheetId = `${id}-sheet`
  const sheetTitle = `${id}-sheet-title`
  const optionId = (index: number) => `${id}-option-${index}`

  const close = (restore = false): boolean => {
    if (!openRef.current) return false
    openRef.current = false
    typeAhead.current = { term: '', time: 0 }
    setOpen(false)
    if (restore) {
      const oldTrigger = trigger.current
      window.cancelAnimationFrame(restoreFrame.current)
      restoreFrame.current = window.requestAnimationFrame(() => {
        restoreFrame.current = 0
        if (oldTrigger?.isConnected && trigger.current === oldTrigger &&
          (document.activeElement === document.body || document.activeElement === oldTrigger || !document.activeElement)) {
          oldTrigger.focus({ preventScroll: true })
        }
      })
    }
    return true
  }

  const show = (previous = false): void => {
    if (!options.length || openRef.current) return
    window.cancelAnimationFrame(restoreFrame.current)
    restoreFrame.current = 0
    setActive(selected >= 0 ? selected : previous ? options.length - 1 : 0)
    openRef.current = true
    setOpen(true)
  }

  const choose = (index: number): void => {
    const item = options[index]
    if (!item || !close(true)) return
    onChoose(item.value)
  }

  useEffect(() => {
    const media = window.matchMedia(sheetMedia)
    const change = () => setMobile(media.matches)
    change()
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])

  useEffect(() => () => window.cancelAnimationFrame(restoreFrame.current), [])

  useLayoutEffect(() => {
    if (!open) return
    if (mobile) {
      const unlock = holdPageStill()
      listbox.current?.focus({ preventScroll: true })
      return unlock
    }
    trigger.current?.focus({ preventScroll: true })
    const positionPopup = () => {
      const box = trigger.current?.getBoundingClientRect()
      const panel = popover.current
      if (!box || !panel) return
      const below = Math.max(0, window.innerHeight - box.bottom - 16)
      const above = Math.max(0, box.top - 16)
      const upward = below < 220 && above > below
      panel.dataset.side = upward ? 'above' : 'below'
      panel.style.setProperty('--ll-popup-height', `${upward ? above : below}px`)
    }
    positionPopup()
    window.addEventListener('resize', positionPopup)
    window.addEventListener('scroll', positionPopup, { passive: true })
    const dismiss = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || root.current?.contains(event.target)) return
      // Do not steal focus from an outside link/control the person intentionally pressed.
      openRef.current = false
      typeAhead.current = { term: '', time: 0 }
      setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss, true)
    return () => {
      document.removeEventListener('pointerdown', dismiss, true)
      window.removeEventListener('resize', positionPopup)
      window.removeEventListener('scroll', positionPopup)
    }
  }, [mobile, open])

  useLayoutEffect(() => {
    const popup = listbox.current
    const item = popup?.children.item(active)
    if (!open || !popup || !(item instanceof HTMLElement)) return
    const top = item.offsetTop
    const bottom = top + item.offsetHeight
    if (top < popup.scrollTop) popup.scrollTop = top
    else if (bottom > popup.scrollTop + popup.clientHeight) popup.scrollTop = bottom - popup.clientHeight
  }, [active, mobile, open])

  const navigate = (event: KeyboardEvent<HTMLElement>): void => {
    if (!openRef.current) return
    const max = options.length - 1
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); setActive(index => Math.min(max, index + 1)); return
      case 'ArrowUp': event.preventDefault(); setActive(index => Math.max(0, index - 1)); return
      case 'Home': event.preventDefault(); setActive(0); return
      case 'End': event.preventDefault(); setActive(max); return
      case 'PageDown': event.preventDefault(); setActive(index => Math.min(max, index + 7)); return
      case 'PageUp': event.preventDefault(); setActive(index => Math.max(0, index - 7)); return
      case 'Enter':
      case ' ': event.preventDefault(); choose(active); return
      case 'Escape': event.preventDefault(); close(true); return
      case 'Tab': if (!mobile) close(); return
      default: {
        if (event.key.length !== 1 || event.ctrlKey || event.altKey || event.metaKey || event.nativeEvent.isComposing) return
        const now = performance.now()
        const character = event.key.toLocaleLowerCase('zh-TW')
        const term = now - typeAhead.current.time < 700 ? typeAhead.current.term + character : character
        typeAhead.current = { term, time: now }
        const repeated = term.split('').every(letter => letter === character)
        const target = repeated ? character : term
        const order = [...options.slice(active + 1), ...options.slice(0, active + 1)]
        const next = order.find(option => option.label.toLocaleLowerCase('zh-TW').startsWith(target))
        if (next) {
          event.preventDefault()
          setActive(options.indexOf(next))
        }
      }
    }
  }

  const renderList = () => (
    <div id={listboxId} className="ll-select-listbox" role="listbox" aria-labelledby={mobile ? sheetTitle : labelId}
      data-qa="select-listbox" ref={listbox} tabIndex={mobile ? 0 : undefined}
      aria-activedescendant={mobile && options[active] ? optionId(active) : undefined}
      onKeyDown={mobile ? navigate : undefined}>
      {options.map((item, index) => (
        <div key={item.value} id={optionId(index)} role="option" aria-selected={index === selected}
          className="ll-select-option" data-active={index === active ? 'true' : undefined}
          onPointerDown={mobile ? undefined : event => event.preventDefault()}
          onClick={() => choose(index)}>
          <span>{item.label}</span>
          {index === selected && <Icon name="check" size={20} />}
        </div>
      ))}
    </div>
  )

  return (
    <div className="ll-select" ref={root}>
      <label id={labelId} htmlFor={id} className="ll-select-label">{label}</label>
      <div className="ll-select-anchor">
        <button ref={trigger} id={id} type="button" role="combobox" className="ll-select-trigger" data-qa="select-trigger"
          aria-expanded={open} aria-haspopup={mobile ? 'dialog' : 'listbox'}
          aria-controls={open ? mobile ? sheetId : listboxId : undefined}
          aria-labelledby={labelId} aria-describedby={[`${valueId}`, describedBy].filter(Boolean).join(' ')}
          aria-activedescendant={open && !mobile && options[active] ? optionId(active) : undefined}
          disabled={!options.length}
          onBlur={event => {
            if (!mobile && openRef.current && event.relatedTarget && !root.current?.contains(event.relatedTarget)) close()
          }}
          onClick={() => openRef.current ? close(true) : show()}
          onKeyDown={event => {
            if (openRef.current) return navigate(event)
            if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
              event.preventDefault()
              show(event.key === 'ArrowUp')
            }
          }}>
          <span id={valueId} data-placeholder={selected < 0 ? 'true' : undefined}>
            {options[selected]?.label ?? placeholder ?? `請選擇${label}`}
          </span>
          <Icon name="down" size={19} />
        </button>
        {open && !mobile && <div className="ll-select-popover" ref={popover}>{renderList()}</div>}
      </div>
      {open && mobile && createPortal(
        <div className="ll-select-backdrop" data-qa="select-backdrop" onClick={event => {
          if (event.target === event.currentTarget) close(true)
        }}>
          <section id={sheetId} className="ll-select-sheet" data-qa="select-sheet" role="dialog"
            aria-modal="true" aria-labelledby={sheetTitle} onKeyDown={event => {
              if (event.defaultPrevented) return
              if (event.key === 'Escape') {
                event.preventDefault()
                close(true)
              }
              if (event.key === 'Tab') {
                event.preventDefault()
                if (document.activeElement === listbox.current) closeButton.current?.focus()
                else listbox.current?.focus()
              }
            }}>
            <header className="ll-select-sheet-heading">
              <h2 id={sheetTitle}>選擇{label}</h2>
              <button ref={closeButton} type="button" className="ll-select-dismiss" aria-label="關閉選單"
                onClick={() => close(true)}><Icon name="close" /></button>
            </header>
            {renderList()}
          </section>
        </div>,
        document.body,
      )}
    </div>
  )
}
