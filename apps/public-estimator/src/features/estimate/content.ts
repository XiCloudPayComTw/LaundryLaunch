import type { Decoration, EstimateInput, Shape, WaterTowerLocation } from '@laundrylaunch/estimate-core'
import type { Step } from './draft'

export const PREVIEW_DISCLOSURE = '非正式驗收版｜非正式報價／價格待確認'

export const stages = ['營業地區', '店面空間', '工程條件', '設備組合', '裝潢風格', '需求確認'] as const
export const stageFor: Record<Step, number> = {
  county: 0, district: 0, area: 1, shape: 1, gas: 2, connection: 2, tower: 2,
  mode: 3, equipment: 3, decoration: 4, confirm: 5, result: 5,
}

export const decorationInfo: Record<Decoration, { name: string; detail: string }> = {
  A: { name: '潔白簡約', detail: '以明亮潔白與俐落線條為主，保留容易清潔的日常配置。' },
  B: { name: '摩登質感', detail: '較完整的分區燈光，搭配自然木色與現代材質。' },
  C: { name: '精品旗艦', detail: '以層次材質、造型立面與燈光營造更鮮明的店面形象。' },
}

export const shapeInfo: Record<Shape, { title: string; ratio: number }> = {
  '1:1': { title: '接近方形', ratio: 1 },
  '1:1.5': { title: '略長方形', ratio: 1.5 },
  '1:2': { title: '長方形', ratio: 2 },
  '1:3': { title: '狹長形', ratio: 3 },
}

export const waterInfo: Record<WaterTowerLocation, { name: string; detail: string }> = {
  indoor: { name: '室內維修區', detail: '水塔與清距占用室內配置空間。' },
  outdoor: { name: '室外', detail: '室外塔體不扣室內坪數；仍須確認可安裝位置。' },
  roof: { name: '屋頂', detail: '屋頂塔體不扣室內坪數；需現勘確認承載及合法使用。' },
}

export const gasNames = { natural: '天然氣', lpg: '桶裝瓦斯' }
export const connectionNames: Record<NonNullable<EstimateInput['naturalGasConnection']>, string> = {
  existing: '已接管', unconnected: '尚未接管', unknown: '不確定',
}

export const copy = {
  county: ['店面在哪個縣市？', '只選地區，不需要填寫完整地址。'],
  district: ['位於哪個鄉鎮市區？', '行政區僅用於地區定位，不會單獨改變設備價格。'],
  area: ['實際可使用坪數是多少？', '填一樓店面的可用面積，不含公設、廁所、室外或無法使用的柱體與隔間。設備、通道及維修空間不必先扣除。'],
  shape: ['哪個形狀最接近店面？', '選接近的長短邊比例，不用丈量長寬。示意不等於配置圖。'],
  gas: ['預計使用哪種瓦斯？', '用於檢查設備與能源相容性，不會自動替您更改選擇。'],
  connection: ['天然氣目前有接管嗎？', '未接管或不確定時，外部接管由專業人員現勘確認，費用另計。'],
  tower: ['水塔預計放在哪裡？', '本步驟只判斷室內空間是否需要保留位置。'],
  mode: ['想用哪種方式配置設備？', '選一種方式，稍後仍可返回修改。'],
  equipment: ['確認設備需求', '容量、尺寸及圖像未核實時，僅保留型號與台數，不當作正式設備清單。'],
  decoration: ['選擇偏好的裝潢風格', '三種方向皆為本階段的規劃選項，實際工項與樣品須另確認。'],
  confirm: ['確認您的展店需求', '請先核對條件；您可以修改單一步驟，不用重填。'],
  result: ['預估展店建置費用', '估價適用一樓初步規劃，不能替代現勘、施工可行性判斷或正式報價。'],
} satisfies Record<Step, readonly [string, string]>
