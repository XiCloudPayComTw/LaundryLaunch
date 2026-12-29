import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../components/Icons'
import { renderEstimatePng } from './estimate-png'
import type { estimatePngModel } from './estimate-png'

type FileOffer = { file: File; url: string }

export const PngExport = ({ model }: { model: ReturnType<typeof estimatePngModel> }) => {
  const [offer, setOffer] = useState<FileOffer | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const current = useRef<AbortController | null>(null)
  const offeredUrl = useRef<string | null>(null)
  const sharing = useRef(false)

  useEffect(() => () => {
    current.current?.abort()
    current.current = null
    if (offeredUrl.current) URL.revokeObjectURL(offeredUrl.current)
    offeredUrl.current = null
  }, [])

  const download = async () => {
    if (current.current || sharing.current) return
    const request = new AbortController()
    current.current = request
    setBusy(true)
    setNotice('正在本機製作圖片…')
    try {
      const blob = await renderEstimatePng(model, import.meta.env.BASE_URL, request.signal)
      if (request.signal.aborted) return
      const filename = 'LaundryLaunch-' + (model.status === 'estimate' ? 'estimate' : 'request') + '-' + model.date.replace(/\D/gu, '') + '.png'
      const file = new File([blob], filename, { type: 'image/png' })
      const url = URL.createObjectURL(file)
      if (offeredUrl.current) URL.revokeObjectURL(offeredUrl.current)
      offeredUrl.current = url
      setOffer({ file, url })
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.append(anchor)
      try { anchor.click() } finally { anchor.remove() }
      setNotice('圖片已在本機製作。若沒有開始下載，可開啟圖片後長按儲存。')
    } catch {
      if (!request.signal.aborted) setNotice('此裝置或瀏覽器無法製作圖片。請改用支援 PNG 的瀏覽器，或截圖本頁摘要。')
    } finally {
      if (current.current === request) {
        current.current = null
        setBusy(false)
      }
    }
  }

  const canShare = (() => {
    if (!offer || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false
    try { return navigator.canShare({ files: [offer.file] }) } catch { return false }
  })()

  const share = async () => {
    if (!offer || !canShare || sharing.current) return
    sharing.current = true
    try { await navigator.share({ files: [offer.file], title: model.title }) }
    catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setNotice('無法從此瀏覽器直接分享，可先下載圖片再分享。')
    } finally { sharing.current = false }
  }

  return (
    <section className="export-panel" aria-labelledby="png-export-title">
      <p className="eyebrow">SAVE A COPY</p>
      <h3 id="png-export-title">把這次的規劃帶走</h3>
      <p>PNG 在此裝置產生，不上傳資料。{model.status === 'draft' ? '摘要不含價格。' : '含稅區間僅供初步評估。'}</p>
      <div className="button-row">
        <button data-qa="download-png" type="button" className="button button-primary" disabled={busy}
          onClick={() => { void download() }}>
          <Icon name="download" size={18} />{busy ? '製作圖片中…' : '下載 PNG'}
        </button>
        {canShare && <button type="button" className="button button-secondary" onClick={() => { void share() }}>分享 PNG</button>}
        {offer && <a className="button button-secondary" href={offer.url} target="_blank" rel="noopener noreferrer">開啟圖片</a>}
      </div>
      {notice && <p className="export-notice" role="status">{notice}</p>}
    </section>
  )
}
