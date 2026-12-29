import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Brand, liveConfiguration } from './ApprovedAssets'
import { Icon } from './Icons'
import { INTRO_KEY } from '../features/estimate/draft'
import { PREVIEW_DISCLOSURE } from '../features/estimate/content'

const PreviewNotice = () => !liveConfiguration ? (
  <div className="preview-disclosure" role="note" data-qa="preview-notice">
    <span className="site-width">{PREVIEW_DISCLOSURE}</span>
  </div>
) : null

let introSeenInMemory = false
const shouldPlayIntro = (): boolean => {
  if (introSeenInMemory || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
  try { return sessionStorage.getItem(INTRO_KEY) !== '1' } catch { return true }
}

const rememberIntro = () => {
  introSeenInMemory = true
  try { sessionStorage.setItem(INTRO_KEY, '1') } catch { /* in-session memory fallback */ }
}

export const Layout = () => {
  const [intro, setIntro] = useState(shouldPlayIntro)
  const skipRef = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    if (!intro) return
    rememberIntro()
    skipRef.current?.focus({ preventScroll: true })
    const timer = window.setTimeout(() => setIntro(false), 2_000)
    return () => window.clearTimeout(timer)
  }, [intro])
  useEffect(() => {
    if (intro) return
    window.scrollTo({ top: 0, left: 0 })
    const main = document.getElementById('main-content')
    if (main && !main.contains(document.activeElement)) main.focus({ preventScroll: true })
  }, [intro, pathname])

  if (intro) {
    return (
      <main className="intro-screen" aria-label="LaundryLaunch 開場">
        <div className="intro-identity">
          <Brand intro />
          {!liveConfiguration && <span className="micro-label">品牌標誌暫用字樣</span>}
          <PreviewNotice />
        </div>
        <button ref={skipRef} type="button" data-qa="intro-skip" className="button button-secondary intro-skip"
          onClick={() => setIntro(false)}>
          略過開場 <Icon name="arrow" size={17} />
        </button>
      </main>
    )
  }

  return (
    <div className="site-shell">
      <button className="skip-link" type="button" onClick={() => document.getElementById('main-content')?.focus()}>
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

