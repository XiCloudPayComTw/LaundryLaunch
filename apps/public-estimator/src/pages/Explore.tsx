import { Link } from 'react-router-dom'
import { Icon } from '../components/Icons'

const preparation = [
  {
    title: '店面空間',
    description: '準備一樓實際可用坪數與大致格局。先排除公設、廁所、室外與無法使用的區域，但不用先扣設備、通道或維修空間。',
  },
  {
    title: '工程條件',
    description: '確認打算使用天然氣或桶裝瓦斯、水塔可能的位置。天然氣未接管或不確定時，外部接管需現勘另估。',
  },
  {
    title: '設備與裝潢',
    description: '可先選希望的機型與台數，或記錄智慧推薦需求。裝潢方向用於前期討論；實際設備尺寸、清距和安裝條件須再核實。',
  },
] as const

export const Explore = () => (
  <main id="main-content" tabIndex={-1} className="site-width simple-page explore-page">
    <Link className="back-button" to="/"><Icon name="back" /> 返回首頁</Link>
    <header className="explore-header">
      <p className="eyebrow home-edition">02 / EXPLORE</p>
      <h1>展店前，先把三件事理清。</h1>
      <p>適用實際可使用面積 20–100 坪的一樓店面。先整理現有條件，不必一次備齊完整圖面。</p>
    </header>
    <ol className="planning-checklist" aria-label="展店前的三項準備">
      {preparation.map(({ title, description }, index) => (
        <li key={title}>
          <span className="plan-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <h2>{title}</h2>
          <p>{description}</p>
        </li>
      ))}
    </ol>
    <section className="explore-scope" aria-labelledby="scope-title">
      <div>
        <p className="eyebrow">WHAT YOU GET</p>
        <h2 id="scope-title">完成後可以帶走什麼？</h2>
      </div>
      <div>
        <p>一份地區、空間、工程與設備的需求摘要，可回頭修改並在本機匯出 PNG。正式估價要等設備規格、施工範圍與計價資料核定。</p>
        <p>拆除、消防、外部增容及特殊工程不在目前的估價範圍內。</p>
      </div>
    </section>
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
