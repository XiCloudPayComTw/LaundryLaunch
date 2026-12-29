import { Link } from 'react-router-dom'
import { Contact, liveConfiguration } from '../components/ApprovedAssets'
import { Icon } from '../components/Icons'

export const Home = () => (
  <main id="main-content" tabIndex={-1} className="home site-width">
    <div className="home-intro">
      <div>
        <p className="eyebrow home-edition">LAUNDRY PLANNING</p>
        <h1>先算清楚，<br />再開店。</h1>
      </div>
      <div className="home-intro-detail">
        <p className="home-description">把店面、洗烘設備與基本工程放在一起規劃。不用填地址或丈量長寬，就能先整理一份展店需求。</p>
        <ul className="home-facts" aria-label="適用條件">
          <li><Icon name="pin" size={16} />一樓店面</li>
          <li>實際可用 20–100 坪</li>
        </ul>
      </div>
    </div>

    <div className="entry-grid">
      <article className="entry-card entry-primary">
        <div className="entry-topline"><span>01 / ESTIMATE</span><Icon name="grid" size={19} /></div>
        <div className="entry-graphic entry-machine" aria-hidden="true">
          <div className="machine-outer"><span /><i /><i /></div>
        </div>
        <div className="entry-content">
          <p>選店面條件，再選設備與工程</p>
          <h2>我想直接估價</h2>
          <Link to="/estimate" className="button button-light" data-qa="start-estimate">
            開始規劃 <Icon name="arrow" />
          </Link>
        </div>
      </article>
      <article className="entry-card entry-secondary">
        <div className="entry-topline"><span>02 / EXPLORE</span><Icon name="spark" size={19} /></div>
        <div className="entry-graphic entry-architecture" aria-hidden="true"><i /><i /><i /></div>
        <div className="entry-content">
          <p>先看要準備的資料與評估範圍</p>
          <h2>我想先了解</h2>
          <Link to="/explore" className="button button-secondary">前往了解 <Icon name="arrow" /></Link>
        </div>
      </article>
    </div>

    <aside className="home-note" aria-labelledby="home-note-title">
      <div>
        <p className="eyebrow">BEFORE YOU START</p>
        <h2 id="home-note-title">規劃是第一步，現勘才確認能否施工。</h2>
        <p>坪數超出範圍、離島或特殊交通條件的案場，須另行評估。</p>
      </div>
      {liveConfiguration && <Contact />}
    </aside>
  </main>
)
