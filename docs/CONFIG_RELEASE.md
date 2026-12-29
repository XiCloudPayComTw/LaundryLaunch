# 離線管理與設定發布
- 離線視覺化工具：設備、價格、工程基本/增量/最低費、適用人工/運輸部分、區域、方案、附屬設施、水塔規格級距、空間規則、評分權重、稅/浮動/取整、聯絡/期限，以及試算與錯誤訊息、匯入匯出。
- 單一估價設定 schema：schemaVersion, configVersion, updatedAt, status (draft/test/production), equipment, pricing, spaceRules, recommendation, decoration, region, fixtures, brand/contact。正式 schema 待實作。不可放進貨成本/利潤、私人備註、密鑰或內部資料；前端所有運算及公開參數可被讀取。
- 原本價格空缺；測試樣本需標記 test 並與正式資料分開。未知不能零元；版本不相容拒絕匯入；欄位錯誤明確列出；無效權重、面積、價、能源、尺寸拒絕發布。日後有意的0元須由資料口徑明確認證而非缺值。匯出前比較差異、批次估價測試與備份，生成僅公開所需設定。
- 本機匯出 JSON → 交由 ChatGPT/工程人員驗證 → 更新 branch → PR 測試 → 技術總監審查及 CI 通過後依使用者既有授權合併 → 僅正式發布門檻皆通過才觸發 Pages 自動部署。公開網站不提供管理設定匯入/匯出（客戶PNG是結果摘要例外）。
- 正式上線門檻：所有選用機型規格/照片/價格確認；必要設施及工程計價齊全；案例校正；品牌LOGO/公司名/LINE官方連結/電話核准；測試通過；清楚含/不含範圍、適用條件；不得將測試/不完整估價公布為正式。可獨立預覽測試版但必須標示，不顯示未核准正式價格；Pages 未啟用需先設定 Actions source。PR 不部署公開正式版；技術總監可於實際審查、CI／可驗證測試通過且無重大未解缺失後自主合併，執行代理不自行合併。尚未核准或未驗證的價格／品牌／設備不因合併而獲准發布。

## 第二批：視覺化工作台與安全遷移
離線應用獨立建置為單一 HTML，不使用 CDN、外部 API、資料庫。設備、費用、區域、裝潢、空間／附屬設施／水塔、品牌與聯絡、推薦權重／稅的欄位以表單管理；設定匯入、備份、差異檢查、驗證及輸出走共用 schema。原型測試明確標記與正式資料分離，不因基本欄位填齊就自動核准價格、素材或發布。不得匯入真實內部進貨成本、利潤、客戶資料或秘鑰。退役型號和 ID 不作別名；不相容舊檔須明示並經重新選擇/建置。公版網站沒有設定管理入口，不保存管理工具資料。
PR 的可下載非正式 preview artifact 僅含獨立的 public build、離線管理 HTML、啟動說明；非 Pages 部署。正式 release 持續要求完整核准的設定與有效資產；測試 fixture 不進公版 bundle。

## 第二批 R1：非正式線上驗收與正式發布分離
新增只接受無正式設定及 A 八款公版草稿的 `npm run build:preview`，線上 artifact 只包含經驗證的公版 dist，頁面及 PNG 清楚非正式／價格待確認。私有價格、synthetic test、離線 manager、設定入口不進線上 artifact。獨立人工 workflow 僅 reviewed main SHA、明確 opt-in，既有正式 release 規則不變；正式 config/path 曾進 main 歷史後不允許恢復 draft preview。完整部署操作和拒絕條件見 [PAGES_PREVIEW.md](PAGES_PREVIEW.md)。本輪未實際部署、未調整 Pages 設定。
