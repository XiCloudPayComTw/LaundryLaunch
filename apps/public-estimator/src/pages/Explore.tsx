import { Link } from 'react-router-dom'
import { Icon } from '../components/Icons'

export const Explore = () => (
  <main id="main-content" tabIndex={-1} className="site-width simple-page">
    <p className="eyebrow">02 / EXPLORE</p>
    <h1>服務介紹籌備中</h1>
    <p>想先整理店面、設備和工程需求，可以直接進入展店規劃。</p>
    <div className="button-row">
      <Link className="button button-primary" to="/estimate">開始規劃 <Icon name="arrow" /></Link>
      <Link className="button button-secondary" to="/">返回首頁</Link>
    </div>
  </main>
)

export const NotFound = () => (
  <main id="main-content" tabIndex={-1} className="site-width simple-page">
    <p className="eyebrow">LAUNDRY PLANNING</p>
    <h1>找不到這個頁面</h1>
    <p>您可以回到首頁，或繼續展店規劃。</p>
    <div className="button-row">
      <Link className="button button-primary" to="/">返回首頁 <Icon name="arrow" /></Link>
      <Link className="button button-secondary" to="/estimate">展店規劃</Link>
    </div>
  </main>
)
