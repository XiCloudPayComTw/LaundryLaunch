# 設備型號清單與規格採證

## 2026-12-28 A 方案確認（第二批，覆蓋 B 草案）
正式的初始**型號名稱**以下列八款為準。功能分類是估價資料模型的候選用途，不等同已核對實品。完整訂購版本、台灣市場安裝規格、容量、清距、能源、售價與照片使用權仍待公司核定。

| Stable ID | 選定型號 | 品牌／系列 | 候選類型 | 洗／烘／共用槽 |
|---|---|---|---|---|
| EQ-HCT020 | HCT020 | 優淨 | 單洗 | 1/0/0 |
| EQ-HCT030 | HCT030 | 優淨 | 單洗 | 1/0/0 |
| EQ-HCT040 | HCT040 | 優淨 | 單洗 | 1/0/0 |
| EQ-HSG030 | HSG030 | Huebsch | 下洗上烘 | 1/1/0 |
| EQ-HSG050 | HSG050 | Huebsch | 下洗上烘 | 1/1/0 |
| EQ-006 | HTT30 | Huebsch／Alliance Laundry Systems | 雙層烘衣 | 0/2/0 |
| EQ-007 | WD6-11 | Electrolux Professional | 洗脫烘共用槽 | 0/0/1 |
| EQ-008 | WD6-18 | Electrolux Professional | 洗脫烘共用槽 | 0/0/1 |

退役 EQ-001–005 與 HCG020/030/040、HST030/050，不能沉默改指 A 的不同型號或自動移植規格與價格。第二批草稿 configVersion `draft-2026-12-28.3`，結構 schemaVersion 1 保持，舊設定匯入須辨識退役型號並要求重新建置。相同 HTT30/WD6 三款 stable ID 保留。已有客戶草稿需要重新選擇受影響設備，但可保留其他有效條件；重算結果，沒有已核准的舊報價。

## 候選原廠來源（調查日 2026-12-28；未核實本地訂購版本）
以下數值僅是原廠文獻中具體版本/系列的參考，不寫入公開 draft、production config 或推薦/計價。單位名義容量與 mm；不使用包裝尺寸作為安裝外框。

| 型號 | 候選容量與 W × D × H（mm） | 來源及限制 |
|---|---|---|
| HCT020 | 20 lb，660 × 785 × 1092 | [AH18-0017 p.4](https://docs.alliancelaundry.com/adv_pdf/AH18-0017_HCVendGalaxy400-600Washer-Extractor.pdf#page=4)，Galaxy 600 HCT 系列。與本地優淨選定供貨的型號後綴、電氣版本及商品品牌關係待確認。 |
| HCT030 | 30 lb，737 × 897 × 1143 | 同 AH18-0017。 |
| HCT040 | 40 lb，777 × 1074 × 1199 | 同 AH18-0017。 |
| HSG030 | 30 lb 洗／30 lb 烘，櫃體候選約 797 × 1152 × 2023 | [F8690001ENR9](https://docs.alliancelaundry.com/tech_pdf/Production/F8690001en.pdf#page=17) 列 HSG030 型號分支及 S30 規格，p.20–23 櫃體 K/H/L；F=800 mm，完整外廓需核對圖與銘牌。電熱與燃氣版本有差異。 |
| HSG050 | 50 lb 洗／50 lb 烘，櫃體候選約 875 × 1302 × 2141 | 同 F8690001ENR9 的 S50 族，F=902 mm，完整外廓需核對；原廠文件列燃氣型，當地實際燃料、完整訂購碼待核。另 [F8745401EN](https://docs.alliancelaundry.com/tech_pdf/Production/F8745401en.pdf#page=15) 具 HSG030/HSG050 的不同後綴及容量族。 |
| HTT30 | 每槽 30 lb ×2，800 × 1110 × 1940 | [AH21-0137 p.1](https://huebsch.com/wp-content/uploads/2021/10/DL_AH21-0137_SpecSheet_TumbleDryers_en-US.pdf#page=1)，vended stack；需核對氣種及電氣版本。 |
| WD6-11 | 洗15 kg／烘11 kg，800 × 1262 × 1725 | [日本 2024 投幣版產品頁](https://www.electroluxprofessional.com/jp/coinlaundry/wd6-11/)；JP OPL/Touch 等版本需分別核對，不可視為台灣同版。 |
| WD6-18 | 洗27 kg／烘18 kg，940 × 1357 × 1830 | [日本 2024 投幣版產品頁](https://www.electroluxprofessional.com/jp/coinlaundry/wd6-18/)；[JP OPL](https://www.electroluxprofessional.com/jp/wash-and-dry/) 與 [投幣版 2025 型錄](https://www.electroluxprofessional.com/jp/wp-content/uploads/2025/02/250217_Electrolux_coin_catalog_6.0_LR.pdf#page=28) 有不同後綴與深度/接口表示，需確認本地供貨與安裝尺寸。 |

[Huebsch 原廠下洗上烘產品頁](https://huebsch.com/product/vended/stacked-washer-extractor-tumble-dryers/) 支持 30/50 lb 類別。上述只擷取型錄資料的少量事實及來源，不重製型錄圖片或圖紙。未下載、發布或取得商業配圖使用權；在 UI 明示素材待補，非真品示意。無任何實際估價單價。不得自動將候選資料納入正式設定。

## 正式發布前採證
對每個啟用型號取得本地完整型號/銘牌/原廠安裝資料、實際 W/D/H 及前後清距、容量與洗烘功能、電壓相數/給排/燃料/排風等、真正可公開產品照片權利、公司核定估價價格與稅標記。正式資料須經公司確認；原廠候選、行銷名稱、別的市場版本、歷史草案不能當實品來源。數值缺失保持 null/pending，非零元或虛構尺寸。工程以實體機組計數；洗脫烘共用槽不重複計入獨立洗/烘。實際配置仍須現勘校正。

## 第三批工作台採證與報價邊界（2026-12-29）
原廠文獻的 2026-12-28 候選紀錄保留原版；本批沒有把其中任何規格、圖像、售價或候選型號後綴匯入估價設定。完整台灣供貨版本、實機安裝資料與可公開相片仍缺。請供應商沿用上列八個 ID 對應正確的本地產品，以採證文件提供：完整訂購碼、來源／版本／日期、實際外廓 W/D/H 與清距、容量／槽數、電壓相數與給排／瓦斯／排風、圖像使用範圍。設備估價單價（不是成本）逐款註明 NT$／實體台、稅、運送與基本安裝是否內含；包價的拆分由公司確認。參見 [公司填表清單](ESTIMATION_RULES.md)。
