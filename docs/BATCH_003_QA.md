# 第三批驗收｜手機操作、視覺與估價資料就緒

基線：`522f1b1e38fb31d64da53719f4ccf6800948983e`，原 69 個純測試、12 個 Chromium 情境均保留。原本使用 native select 的流程改成實際開啟/選取 listbox；沒有把畫面點擊改成直接寫答案。測試由獨立 QA 在 Dot 原生隔離工作區執行，沒有修改正式設定、合併、部署或使用 ImageGen。

## 根因及驗證界線

| 使用者線上回報 | 程式證據與修法 | 驗證 |
|---|---|---|
| 沒按任何東西，首頁主內容及問答標題有青色輪廓 | 舊版首次載入就呼叫 main/heading 的 `focus()`；瀏覽器可將該程式焦點判為 `:focus-visible`。首頁保留自然 Tab 順序；觸控/滑鼠路由與切題保留語意焦點，只對該導航地標抑制輪廓，**不取消**使用者鍵盤控制項的可見焦點。 | 量測實際 computed outline；初始 body 焦點、第一個 Tab 到 skip link、鍵盤進入問答或打開下拉維持可見焦點。 |
| iPhone／LINE 原生下拉深灰彈窗中不明圓點 | 截圖可辨識黑點及原生系統選單，但未知它是觸控指示、選取裝飾或 webview 行為。未能證明原因；改為本地客製化白色 bottom sheet／桌面 dropdown，不再使用這三題的原生 select。 | 真實瀏覽器觸控／窄寬模擬、ARIA/modal 邊界、82 選項（81 整數與人工評估）、鍵盤 Home/End/Arrow/Escape、外點關閉、恢復焦點、背景鎖定、當前值、重複事件防護、保存及返回。 |
| LOGO 漸隱未完成便切頁 | 原 CSS 動畫與卸載均綁 2 秒，計時器可能早於實際動畫最後一幀。改由動畫完成劃分 settled 透明度 0、等待可見畫面幀才卸載；處理未收到動畫事件、還原前景、略過與減少動態。 | DOM 事件捕捉實際 CSS `animationend` 記錄 opacity=0 且節點還在；另以可控 visibility 與抑制事件測 fallback、跳過、session 記憶與 reduced motion。 |

## 回歸矩陣

- **公版 Chromium**：320／375／390／430／1280px 完整手選，390↔844 顛倒尺寸，前進/返回、重整草稿復原、台數/8 款、已知超量從舊 result 攔下、天然氣接管、模式切換不挾帶手選、自動前進只一次；PNG 實際下載檔頭、尺寸、繪製文字與兩個中文字形可區分，不顯示價格。待缺資料屬 `pending`，合成的已知空間衝突為 `invalid`，兩者不能互相掩蓋。
- **離線 Chromium `file://`**：真實載入 HTML、無外部網路、LocalStorage 權限拒絕、視覺欄位、JSON 匯入/匯出與基準備份、同版設定更新及舊結果零殘留；11 模組缺口的設備價格有 NT$／實體台、稅口徑，明確 0 與未稅不是缺值且不自動通過核准。
- **純 TypeScript**：保留原 69 案，新增 4 案缺口清單與假資料隔離。既有合成 fixtures 覆蓋含稅/未稅、±10%／向外取到 5 萬、區域係數、最低費、空間已知衝突及推薦；不放進公開產物。真實場域、規格、價格和最終標誌仍須由公司確認。
- **Linux WebKit 子集**：窄視窗/裝置設定的 mobile-core 互動，不當作 iOS/Safari APP 或 LINE 實機；啟動 CI WebKit 只在 PR、在原 Chromium 後，下載/依賴真正不可用會明示未驗；正式 Pages 無變更。沒有 WebKit 全量、真實輔助科技或 iOS 軟鍵盤測試。

## 重現條件

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run check
npm run build:preview
npm run verify:preview
npm exec --no -- playwright install --with-deps --only-shell chromium
npm run test:e2e
npm exec --no -- playwright install --with-deps webkit
npm exec --no -- playwright test --config tests/playwright.webkit.config.ts
```

此處不執行 workflow dispatch／Pages 更新。正規 release gate 缺 `config/public-release.json` 時必須拒絕；`main` 需總監審查與合併後才可以手動啟用新版 draft-only 驗收，正式報價仍 HOLD。

## 實際驗證紀錄

最終來源快照獨立 `npm ci --ignore-scripts` 安裝鎖定 140 套件，Node v24.24.0／npm 11.21.3。最終建置快照的 app、核心、測試、scripts 及 CI 共 74 檔 SHA-256 與整合來源完全一致。

- `npm run check` exit 0：TypeScript、ESLint、**73/73**（15 suites；0 fail）、雙 Vite build、輸出隔離。公開預覽三檔 HTML 745 bytes／CSS 25,152 bytes／JS 403,817 bytes；離線單檔 HTML 527,627 bytes，SHA-256 `6720328e0f0e6e1d12a710ff0a1affa367c41042ed2c3bdb0ef96461fe9a472e`，不進公版。
- `npm run build:preview`、`npm run verify:preview` exit 0（公開可閱、noindex 並非權限、無實價/未授權品牌及聯絡資訊、不含離線管理）。`npm run check:release` exit 1，實際 `RELEASE_BLOCKED: 缺少有效的 config/public-release.json`，符合預期。
- 本機 Chromium 官方 161 下載端回應 HTTP 403，系統 wrapper 無執行檔；使用獨立暫存的固定 `@sparticuz/chromium@158.0.1` 實際執行 **Chromium 158.0.8127.0** 和 Playwright 1.66.1，沒有新增專案依賴或繞過部署閘門。本機 WebKit 官方 **27.2 / v2413** 用官方 Microsoft mirror 下載，Linux headless WPE 實際可執行。本機 Playwright 依賴預檢同時檢查 headed GTK，主機未安裝該圖形介面所需函式庫；只在本機關閉此依賴預檢，實際載入隨附的無頭 WPE 引擎測試，CI 不使用此變數。
- **Chromium 18/18 PASS（53.0 秒，2 workers、零重試）**：原 12 案全數保留，新增 5 個焦點／選單／開場情境及 1 個離線清單情境。在 Chromium Touch Emulation 的真實 DOM 觀測 `touchstart`，而非用 CSS 樣式替代使用者事件；有真實匯出 PNG、檔頭及畫字核對。
- **Linux WebKit 3/3 PASS（20.3 秒，1 worker、零重試）**：窄寬觸控切題不出輪廓、只保存一次；82 選項白色清單、焦點循環/回復與背景；開場 CSS 最後置零才卸載。初步版本檢查 `navigator.maxTouchPoints` 在 WPE 回 0，改為觀察頁面實際 `touchstart`，最終兩個引擎均通過，不以環境旗標當作行為證據。
- 開發未動正式 Pages／核准設定；目前只有本機隔離驗證，遠端以實際成果 PR head 的 CI 日誌為準。仍需在總監更新線上驗收網址後，使用者以原本 iPhone 從 LINE 複驗。
