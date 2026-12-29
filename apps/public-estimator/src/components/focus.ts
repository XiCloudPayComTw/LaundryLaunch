let keyboardNavigation = false

// Browser heuristics can report :focus-visible for a programmatic focus after a
// tap, particularly on a touch browser's first load. Only our route targets
// opt into this explicit modality; native keyboard focus on controls is intact.
export const trackNavigationInput = (): (() => void) => {
  const onKey = (event: KeyboardEvent) => {
    if (!event.metaKey && !event.altKey && !event.ctrlKey &&
      !['Shift', 'Alt', 'Control', 'Meta'].includes(event.key)) keyboardNavigation = true
  }
  const onPointer = () => { keyboardNavigation = false }
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('pointerdown', onPointer, true)
  document.addEventListener('touchstart', onPointer, { capture: true, passive: true })
  return () => {
    document.removeEventListener('keydown', onKey, true)
    document.removeEventListener('pointerdown', onPointer, true)
    document.removeEventListener('touchstart', onPointer, true)
  }
}

export const focusNavigationTarget = (target: HTMLElement | null): void => {
  if (!target?.isConnected) return
  target.dataset.navigationFocus = keyboardNavigation ? 'visible' : 'quiet'
  target.focus({ preventScroll: true })
}
