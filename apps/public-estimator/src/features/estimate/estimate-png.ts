import { isProductionReady } from '@laundrylaunch/estimate-core'
import type { Equipment, EstimateConfig, EstimateInput, EstimateResult, EquipmentSelection } from '@laundrylaunch/estimate-core'
import { connectionNames, decorationInfo, gasNames, shapeInfo, waterInfo, PREVIEW_DISCLOSURE } from './content'

export const PNG_WIDTH = 1080
export const PNG_MIN_HEIGHT = 1920
const PNG_MAX_HEIGHT = 12_000
export const estimateScope = {
  included: '洗烘設備、基本運送安裝、基本裝潢、電力與給排水、排風與瓦斯（依需求）、水塔加壓、中島摺衣桌、洗衣籃收納、監視器、儲值兌幣、行動支付、洗劑販賣機、基本招牌及品牌視覺。',
  excluded: '拆除清運、外部水電瓦斯申請或增容、消防、租金、法規申請、冷氣等非必要選配。特殊工程及外部接管，須現勘後另計。',
}

type PngModel = {
  status: 'estimate' | 'draft'
  title: string
  amount: string | null
  previewLabel: typeof PREVIEW_DISCLOSURE | null
  date: string
  brand: string | null
  logo: string | null
  contact: string[]
  sections: { title: string; lines: string[] }[]
}

const graphicsPath = /^assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:avif|webp|png|jpe?g|svg)$/iu
const money = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 })
const dateFormat = new Intl.DateTimeFormat('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Taipei' })

const lineContact = (value: string | null): string | null => {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.port && !url.username && !url.password && ['lin.ee', 'line.me'].includes(url.hostname)) return url.href
  } catch { /* Invalid and remote contact links never appear. */ }
  return null
}

/** Public-only export data. Raw prices, fixtures, customer input, HTML and internal config never enter the canvas. */
export const estimatePngModel = (
  input: EstimateInput, models: readonly Equipment[], selection: EquipmentSelection, result: EstimateResult | null,
  config: EstimateConfig, now = new Date(),
): PngModel => {
  const live = config.status === 'production' && isProductionReady(config).ok
  const range = live && result?.status === 'ready' ? result.range : null
  const validRange = range && Number.isSafeInteger(range.min) && Number.isSafeInteger(range.max)
    && range.min >= 0 && range.max >= range.min
  const amount = validRange ? 'NT$ ' + money.format(range.min) + ' – ' + money.format(range.max) : null
  const brand = live && config.brand.approved ? config.brand.name : null
  const logo = brand && config.brand.logo && graphicsPath.test(config.brand.logo) ? config.brand.logo : null
  const contact: string[] = []
  if (live && config.contact.approved) {
    const line = lineContact(config.contact.lineUrl)
    const phone = config.contact.telephone
    if (line) contact.push('LINE：' + line)
    if (phone && /^[+\d() -]{6,25}$/u.test(phone) && /\d/u.test(phone)) contact.push('電話：' + phone)
  }
  const labels = new Map(models.map((model) => [model.id, model]))
  const equipment = selection.flatMap(({ id, quantity }) => {
    const model = labels.get(id)
    if (!model || !Number.isSafeInteger(quantity) || quantity < 1) return []
    const capacity = live && model.verification === 'verified'
      ? [model.washKg === null ? '' : '洗 ' + model.washKg + ' kg',
          model.dryKg === null ? '' : '烘 ' + model.dryKg + ' kg' + (model.kind === 'stackDryer' ? ' × 2' : '')]
        .filter(Boolean).join('／')
      : ''
    return [model.brand + ' ' + model.model + ' × ' + quantity + ' 台' + (capacity ? '・' + capacity : '・規格待確認')]
  })
  const gas = gasNames[input.gas] + (input.naturalGasConnection ? '／' + connectionNames[input.naturalGasConnection] : '')
  const sections = [
    { title: '店面條件', lines: [
      input.county + ' ' + input.district,
      '一樓規劃 · 實際可用 ' + input.areaPing + ' 坪 · ' + shapeInfo[input.shape].title + '（' + input.shape + '）',
      gas + '｜水塔：' + waterInfo[input.waterTowerLocation].name,
      '裝潢方向：' + input.decoration + '｜' + decorationInfo[input.decoration].name,
    ] },
    { title: input.mode === 'manual' ? '手選設備需求' : '智慧推薦',
      lines: equipment.length ? equipment : ['尚無可驗證的推薦設備組合。'] },
    { title: '預計包含', lines: [estimateScope.included] },
    { title: '不包含', lines: [estimateScope.excluded] },
    { title: '使用提醒', lines: [
      amount ? '含稅初步費用區間，並非正式報價或付款依據。'
        : '價格待確認。本圖僅整理需求，不含任何正式或測試金額。',
      '不代表設備相容、現場可施工或得以開店；尺寸、清距、機電與特殊工項須經現勘確認。',
    ] },
  ]
  if (input.gas === 'natural' && input.naturalGasConnection !== 'existing') {
    sections[4].lines.push('現有天然氣接管資料未確認，外部接管需另行評估。')
  }
  if (contact.length) sections.push({ title: '聯繫', lines: contact })
  return { status: amount ? 'estimate' : 'draft', title: amount ? '預估展店建置費用' : '非正式需求摘要',
    amount, previewLabel: live ? null : PREVIEW_DISCLOSURE, date: dateFormat.format(now), brand, logo, contact, sections }
}

const nonStarter = /^[，。、；：！？）》」』】％…,.!?;:)\]}]/u

/** Measured wrapping on graphemes. Long model names/URLs may wrap without clipping or splitting emoji. */
export const wrapPngText = (text: string, maxWidth: number, measure: (line: string) => number): string[] => {
  const tokenize = (line: string) => typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter('zh-TW', { granularity: 'grapheme' }).segment(line), ({ segment }) => segment)
    : Array.from(line)
  return text.split('\n').flatMap((paragraph) => {
    let line = ''
    const lines: string[] = []
    for (const glyph of tokenize(paragraph)) {
      if (!line && /^\s$/u.test(glyph)) continue
      if (line && measure(line + glyph) > maxWidth) {
        const previous = tokenize(line.trimEnd())
        const tail = previous.at(-1)
        if (nonStarter.test(glyph) && previous.length > 1 && tail && measure(tail + glyph) <= maxWidth) {
          lines.push(previous.slice(0, -1).join('').trimEnd())
          line = tail + glyph
        } else {
          lines.push(line.trimEnd())
          line = glyph.trimStart()
        }
      } else line += glyph
    }
    if (line || lines.length === 0) lines.push(line.trimEnd())
    return lines
  })
}

const font = "'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
type Paint = (ctx: CanvasRenderingContext2D) => void

const loadLogo = async (path: string | null, base: string, signal?: AbortSignal): Promise<HTMLCanvasElement | null> => {
  if (!path || !graphicsPath.test(path)) return null
  let objectUrl: string | null = null
  try {
    const target = new URL(base.replace(/\/?$/u, '/') + path, window.location.href)
    if (target.origin !== location.origin || !/^https?:$/u.test(target.protocol)) return null
    const timeLimit = AbortSignal.timeout(2_000)
    const loadSignal = signal ? AbortSignal.any([signal, timeLimit]) : timeLimit
    const response = await fetch(target, { mode: 'same-origin', redirect: 'error', signal: loadSignal })
    if (!response.ok) return null
    const blob = await response.blob()
    if (blob.size > 4_194_304 || !blob.type.startsWith('image/')) return null
    const img = new Image()
    objectUrl = URL.createObjectURL(blob)
    img.src = objectUrl
    await img.decode()
    if (loadSignal.aborted || !img.naturalWidth || !img.naturalHeight) return null
    // Prove the decoded logo is origin-clean before it reaches the final export canvas.
    const logo = document.createElement('canvas')
    const ratio = Math.min(156 / img.naturalWidth, 72 / img.naturalHeight)
    logo.width = Math.max(1, Math.round(img.naturalWidth * ratio))
    logo.height = Math.max(1, Math.round(img.naturalHeight * ratio))
    const ctx = logo.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, logo.width, logo.height)
    ctx.getImageData(0, 0, 1, 1)
    return logo
  } catch { return null }
  finally { if (objectUrl) URL.revokeObjectURL(objectUrl) }
}

export const renderEstimatePng = async (model: PngModel, base: string, signal?: AbortSignal): Promise<Blob> => {
  const canvas = document.createElement('canvas')
  canvas.width = PNG_WIDTH
  canvas.height = PNG_MIN_HEIGHT
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('裝置不支援畫布匯出')
  const logo = await loadLogo(model.logo, base, signal)
  try {
    if (signal?.aborted) throw new Error('圖片製作已取消')
    const paint: Paint[] = []
    const padding = 72, width = PNG_WIDTH - padding * 2
    let y = 72
    const box = (x: number, top: number, w: number, h: number, fill: string) =>
      paint.push((c) => { c.fillStyle = fill; c.fillRect(x, top, w, h) })
    const text = (line: string, size: number, color: string, weight = 450, x = padding, maxWidth = width, height = size * 1.55) => {
      const style = weight + ' ' + size + 'px ' + font
      ctx.font = style
      const lines = wrapPngText(line, maxWidth, (piece) => ctx.measureText(piece).width)
      const top = y
      paint.push((c) => {
        c.fillStyle = color; c.font = style; c.textBaseline = 'top'
        lines.forEach((piece, i) => c.fillText(piece, x, top + i * height, maxWidth))
      })
      y += lines.length * height
    }

    if (logo) {
      const top = y
      paint.push((c) => c.drawImage(logo, padding, top))
      y += logo.height + 22
    }
    text(model.brand ?? 'LaundryLaunch', 32, '#26343a', 670)
    text('自助洗衣展店規劃 ｜ ' + model.date, 29, '#555555')
    y += 28
    const panelTop = y
    const insertAt = paint.length
    y += 41
    box(padding + 42, y, 44, 4, '#99c8bf')
    y += 18
    if (model.previewLabel) text(model.previewLabel, 29, '#ffffff', 650, padding + 42, width - 84)
    text(model.title, 34, '#e5e5e5', 550, padding + 42, width - 84)
    text(model.amount ?? '價格待確認', model.amount ? 52 : 64, '#ffffff', 730, padding + 42, width - 84)
    text(model.amount ? '含稅初步區間 ｜ 非正式報價' : '規格、相容性及計價尚待確認', 29, '#dddddd', 450, padding + 42, width - 84)
    y += 35
    const panelHeight = y - panelTop
    paint.splice(insertAt, 0, (c) => {
      c.fillStyle = '#202b30'; c.beginPath(); c.roundRect(padding, panelTop, width, panelHeight, 22); c.fill()
    })
    y += 52

    model.sections.forEach((section, index) => {
      box(padding, y, width, 2, '#dbe3e2')
      y += 28
      text(String(index + 1).padStart(2, '0') + '   ' + section.title, 33, '#26343a', 690)
      y += 9
      for (const line of section.lines) text(line, 35, '#424242', 450)
      y += 30
    })
    const footer = Math.max(PNG_MIN_HEIGHT - 92, y + 10)
    y = footer
    text('本機產生 · 無資料上傳', 25, '#626262')
    const height = Math.max(PNG_MIN_HEIGHT, Math.ceil(y + 46))
    if (height > PNG_MAX_HEIGHT) throw new Error('摘要超出此裝置可安全輸出的尺寸')
    canvas.height = height
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, PNG_WIDTH, height)
    paint.forEach((draw) => draw(ctx))
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error('瀏覽器無法儲存 PNG')), 'image/png',
    ))
  } finally {
    canvas.width = canvas.height = 1
  }
}
