import { publicConfig } from '../../release'
import { isProductionReady } from '@laundrylaunch/estimate-core'

export const liveConfiguration = publicConfig.status === 'production' && isProductionReady(publicConfig).ok

// Accept only an approved local app asset, never a remote image request or executable URL.
export const localAsset = (value: string | null): string | null => {
  if (!value) return null
  return /^assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:avif|webp|png|jpe?g|svg)$/iu.test(value)
    ? import.meta.env.BASE_URL + value
    : null
}

const safeLine = (value: string | null): string | null => {
  if (!value) return null
  try {
    const url = new URL(value)
    const validHost = ['lin.ee', 'line.me'].includes(url.hostname)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && validHost ? url.href : null
  } catch { return null }
}

export const Brand = ({ intro = false }: { intro?: boolean }) => {
  const brand = liveConfiguration && publicConfig.brand.approved ? publicConfig.brand : null
  const logo = localAsset(brand?.logo ?? null)
  return logo
    ? <img className={intro ? 'intro-logo' : 'brand-logo'} src={logo} alt={brand?.name ?? '品牌標誌'} />
    : <span className="wordmark" aria-label="LaundryLaunch 暫用品牌字樣">
        <span className="wordmark-symbol" aria-hidden="true">LL</span>
        <span>{brand?.name ?? 'LaundryLaunch'}</span>
      </span>
}

export const Contact = () => {
  if (!liveConfiguration || !publicConfig.contact.approved) return <p className="contact-pending">聯絡方式尚待正式確認。</p>
  const { lineUrl, telephone } = publicConfig.contact
  const line = safeLine(lineUrl)
  const digits = telephone && /^[+\d() -]{6,25}$/u.test(telephone) ? telephone.replace(/[^0-9]/gu, '') : ''
  const phone = digits ? (telephone?.trim().startsWith('+') ? '+' : '') + digits : null
  if (!line && !phone) return <p className="contact-pending">聯絡方式尚待正式確認。</p>
  return (
    <div className="contact-actions" aria-label="聯絡方式">
      {line && <a className="button button-line" href={line} rel="noopener noreferrer" target="_blank">LINE 洽詢</a>}
      {phone && <a className="button button-secondary" href={'tel:' + phone}>電話洽詢</a>}
    </div>
  )
}
