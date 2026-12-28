import { Link } from 'react-router-dom'
import { Contact, liveConfiguration } from '../components/ApprovedAssets'
import { Icon } from '../components/Icons'

export const Home = () => (
  <main id="main-content" tabIndex={-1} className="home site-width">
    <div className="home-intro">
      <div>
        <p className="eyebrow">LAUNDRY PLANNING / 01</p>
        <h1>先算清楚，<br className="mobile-break" />再開店。</h1>
      </div>
      <p className="home-description">從店面條件、設備到工程，把自助洗衣展店需求一次理清。不用提供地址或現場尺寸，也能先整理初步規劃。</p>
    </div>

    <div className="entry-grid">
      <article className="entry-card entry-primary">
        <div className="entry-topline"><span>01 / ESTIMATE</span><Icon name="grid" /></div>
        <div className="entry-graphic entry-machine" aria-hidden="true">
          <div className="machine-outer"><span /><i /><i /></div>
        </div>
        <div className="entry-content">
          <p>一樓店面・20–100 坪</p>
          <h2>我想直接估價</h2>
          <Link to="/estimate" className="button button-light" data-qa="start-estimate">
            開始規劃 <Icon name="arrow" />
          </Link>
        </div>
      </article>
      <article className="entry-card entry-secondary">
        <div className="entry-topline"><span>02 / EXPLORE</span><Icon name="spark" /></div>
        <div className="entry-graphic entry-architecture" aria-hidden="true"><i /><i /><i /></div>
        <div className="entry-content">
          <p>服務介紹籌備中</p>
          <h2>我想先了解</h2>
          <Link to="/explore" className="button button-secondary">前往了解 <Icon name="arrow" /></Link>
        </div>
      </article>
    </div>

    <aside className="home-note" aria-label="適用範圍">
      <div>
        <p className="eyebrow">BEFORE YOU START</p>
        <h2>先整理條件，不做施工承諾。</h2>
        <p>適用實際可使用面積 20–100 坪的一樓店面。超出範圍、特殊交通或離島案件需人工評估。</p>
        {!liveConfiguration && <p className="preview-note">品牌、入口攝影與正式估價資料待確認。本版不提供正式金額。</p>}
      </div>
      <Contact />
    </aside>
  </main>
)
