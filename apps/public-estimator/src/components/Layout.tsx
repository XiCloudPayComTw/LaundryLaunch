import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Brand, liveConfiguration } from './ApprovedAssets'
import { Icon } from './Icons'
import { focusNavigationTarget, trackNavigationInput } from './focus'
import { INTRO_KEY } from '../features/estimate/draft'
import { PREVIEW_DISCLOSURE } from '../features/estimate/content'
import '../styles/interactions.scss'

const PreviewNotice = () => !liveConfiguration ? (
  <div className="preview-disclosure" role="note" data-qa="preview-notice">
    <span className="site-width">{PREVIEW_DISCLOSURE}</span>
  </div>
) : null

let introSeenInMemory = false
const reduceMotion = '(prefers-reduced-motion: reduce)'
const introAnimationName = 'll-intro-identity'
// The real end is driven by animationend. The grace period is deliberately
// longer than the CSS 1.85s so late Safari events can't cut off the fade.
const introFallbackMs = 2_450
type IntroPhase = 'playing' | 'settled' | 'done'

const shouldPlayIntro = (): boolean => {
  if (introSeenInMemory || window.matchMedia?.(reduceMotion).matches) return false
  try { return sessionStorage.getItem(INTRO_KEY) !== '1' } catch { return true }
}

const rememberIntro = () => {
  introSeenInMemory = true
  try { sessionStorage.setItem(INTRO_KEY, '1') } catch { /* in-session memory fallback */ }
}

export const Layout = () => {
  const [introPhase, setIntroPhase] = useState<IntroPhase>(() => shouldPlayIntro() ? 'playing' : 'done')
  const { pathname } = useLocation()
  const previousPath = useRef(pathname)
  const introSkip = useRef<HTMLButtonElement>(null)
  const focusAfterIntro = useRef(false)
  const finishIntro = useCallback(() => {
    if (introSkip.current && document.activeElement === introSkip.current) focusAfterIntro.current = true
    setIntroPhase('done')
  }, [])
  const settleIntro = useCallback(() => setIntroPhase((previous) => previous === 'playing' ? 'settled' : previous), [])

  useEffect(trackNavigationInput, [])

  useEffect(() => {
    if (introPhase === 'done') return
    const preference = window.matchMedia(reduceMotion)
    if (preference.matches) finishIntro()
    const onPreferenceChange = (event: MediaQueryListEvent) => {
      if (event.matches) finishIntro()
    }
    preference.addEventListener('change', onPreferenceChange)
    return () => preference.removeEventListener('change', onPreferenceChange)
  }, [finishIntro, introPhase])

  useEffect(() => {
    if (introPhase !== 'playing') return
    rememberIntro()
    const started = performance.now()
    const fallback = () => {
      if (!document.hidden && performance.now() - started >= introFallbackMs - 4) settleIntro()
    }
    const timer = window.setTimeout(() => {
      if (!document.hidden) settleIntro()
    }, introFallbackMs)
    document.addEventListener('visibilitychange', fallback)
    window.addEventListener('pageshow', fallback)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', fallback)
      window.removeEventListener('pageshow', fallback)
    }
  }, [introPhase, settleIntro])

  useEffect(() => {
    if (introPhase !== 'settled') return
    let first = 0
    let second = 0
    const paintThenFinish = () => {
      if (document.hidden || first || second) return
      first = window.requestAnimationFrame(() => {
        first = 0
        second = window.requestAnimationFrame(() => {
          second = 0
          if (!document.hidden) finishIntro()
        })
      })
    }
    paintThenFinish()
    document.addEventListener('visibilitychange', paintThenFinish)
    window.addEventListener('pageshow', paintThenFinish)
    return () => {
      window.cancelAnimationFrame(first)
      window.cancelAnimationFrame(second)
      document.removeEventListener('visibilitychange', paintThenFinish)
      window.removeEventListener('pageshow', paintThenFinish)
    }
  }, [finishIntro, introPhase])

  useEffect(() => {
    if (introPhase !== 'done') return
    const moved = previousPath.current !== pathname || focusAfterIntro.current
    previousPath.current = pathname
    focusAfterIntro.current = false
    window.scrollTo({ top: 0, left: 0 })
    // A fresh home load keeps the natural Tab order so the skip link is first.
    // Real navigation or skipping a focused intro must still announce the new main.
    const main = document.getElementById('main-content')
    if (moved && main && !main.contains(document.activeElement)) focusNavigationTarget(main)
  }, [introPhase, pathname])

  if (introPhase !== 'done') {
    return (
      <main className="intro-screen" aria-label="LaundryLaunch 開場" data-qa="intro-screen">
        <div className="intro-identity" data-qa="intro-identity" data-intro-phase={introPhase}
          onAnimationEnd={(event) => {
            if (event.currentTarget === event.target && event.animationName === introAnimationName) settleIntro()
          }}>
          <Brand intro />
          {!liveConfiguration && <span className="micro-label">品牌標誌暫用字樣</span>}
          <PreviewNotice />
        </div>
        <button ref={introSkip} type="button" data-qa="intro-skip" className="button button-secondary intro-skip"
          onClick={() => { focusAfterIntro.current = true; finishIntro() }}>
          略過開場 <Icon name="arrow" size={17} />
        </button>
      </main>
    )
  }

  return (
    <div className="site-shell">
      <button className="skip-link" type="button" onClick={() => focusNavigationTarget(document.getElementById('main-content'))}>
        跳至主要內容
      </button>
      <header className="site-header">
        <div className="site-width site-header-inner">
          <Link to="/" className="brand-link"><Brand /></Link>
          <span className="site-kicker">展店建置規劃</span>
        </div>
      </header>
      <PreviewNotice />
      <Outlet />
      <footer className="site-footer site-width">
        <span>{liveConfiguration ? '自助洗衣展店規劃' : 'LaundryLaunch ｜ 非正式驗收版'}</span>
        <span>僅供初步規劃，非正式報價</span>
      </footer>
    </div>
  )
}
