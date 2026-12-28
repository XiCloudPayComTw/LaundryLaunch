# 批次 001 R1｜獨立品質驗證

**結論：通過本機程式碼審查所需測試；仍不通過正式發布門檻。** 沒有確認的本地交付設備尺寸、能源、價格、素材與實際現勘校正，不展示正式報價或宣稱施工可行。保留初版 QA 文件，本頁記錄 R1 新增預檢及整數坪數回歸。

## 實際測試結果

由獨立原生 QA（GPT-6.2 Sol Extra High）在新的隔離工作目錄使用相同 lockfile，使用 Node 24.24.0／npm 11.21.3／Vite 8.4.6。比較隔離測試快照與整合原始碼，應用、核心、測試、工具及 CI 未有後續差異。

| 命令／驗證 | 實際結果 |
|---|---|
| `npm ci --ignore-scripts --no-audit --no-fund`（可寫本機 cache） | exit 0，137 packages，約 7 秒；未執行套件安裝 scripts。 |
| `npm run typecheck`、`npm run lint` | exit 0，無未解錯誤。 |
| `npm test` | **50/50 通過**，原 33＋新增 17；9 suites、0 fail／skip，Node runner 約 0.696 秒。 |
| `npm run build:public`、`npm run build:offline` | exit 0，約 0.698s／0.769s；公開 3 檔、離線單一 HTML。 |
| `npm run verify:bundles` | exit 0，無離線設定 UI、合成 fixture、設定 JSON、source map 混入公開預覽。 |
| `npm run check:release`（沒有正式設定）及直接 workspace `build:release` | 均 exit 1，符合預期，未產生 dist-release。 |
| `npm run check:release`（僅在隔離測試目錄暫置完整合成 test 設定） | exit 1，「設定狀態不是 production」；移除隔離測試檔，未碰正式設定。 |
| 啟用本機 Vite Preview（同進程 HTTP），GET `/LaundryLaunch/` 及兩個 bundle 資產 | 全部 HTTP 200；JS/CSS 逐 bytes 比對與 build 一致；JS 含正確 HCG/HST 型號及 pending/invalid 警示，無合成標記、離線編輯器。不是瀏覽器執行或實際 Pages 部署。 |

公開預覽 HTML 692 B、JS 381,113 B、CSS 15,858 B；離線獨立 HTML 468,724 B（SHA-256 `48697044e6dd73e545a84f6c8dd3e3991d9abeb5d33dc25beff0f2de593f6e53`）。

## R1 核心增量與獨立用例

- `tests/preflight-core.test.ts` 10 項：只用面積／形狀、氣源、水塔位置及設備清單可執行 `configurationPreflight`；完整合成幾何能通過初檢，即使價、稅、地區及裝潢資料全部缺值或無效，仍不產生估價。面積越界（包含小數、NaN、Infinity）、無設備、超量、錯誤氣種皆拒絕。
- 已知短邊不足或氣源不相容先判 **invalid**，不因其他設備、設施、價格未知改為 pending；確實缺能源或幾何資料且無已知衝突才判 **pending**，不產出有效配置或價格。合成 test 的 ready 與實際未核實 draft 分開。
- `recommendationPreflight` 不需價格或裝潢；候選搜尋上限 216，若有候選通過簡化預檢才 ready，所有嘗試候選均已知無解時 invalid，即使 draft／缺價亦不能跳過；無法核實則 pending。此函式不返回設備清單或金額；正式候選仍須逐一預檢與估價／發布門檻。
- 合成 generic 下洗上烘（非正式型號）為實體一台、洗一槽、烘一槽，不當雙層烘或共用槽。正式草稿仍只有已指定八款 HCG／HST／HTT30／WD6，沒有加入 HCT/HSG；未確認規格、價格、圖片不以實驗值取代。

## R1 UI／安全實測範圍

- `tests/preflight-ui.test.ts` 7 項：實際共用 `guardedStep` 和 `equipmentPreflight` 純邏輯。20～100 坪共 81 個連續整數；小數舊草稿回到坪數選擇，不偷偷四捨五入。已知無解禁止進入後續裝潢、確認及結果，連保存舊 result、跳轉或顯式 pending 接受都不能繞過。重新調整可救回流程，智慧推薦不挾帶先前手選。
- 範圍未知可保留**非正式需求**，必須顯式接受 pending 才能後續；預設及恢復不接受，且設定版本、店面、氣源、位置或機型變更會改變接受簽名。推薦全已知無解在選裝潢前也攔截。
- 實際原始碼檢視：坪數使用 native select，非數值的人工諮詢選項會移除舊坪數並停在原題；選整數直接 advance，返回有沿用選項。轉場、防雙擊、保存及更新狀態仍透過既有 guard；go、resume 和 render 均使用 guardedStep。invalid 時下一步 disable，提供減量／變更設備／坪數／形狀及工程條件的調整路徑；結果只在 ready 預檢後才呼叫核心計價，pending 明示非正式且無金額。
- 上述為實際源碼、Node 純函式和 HTTP build 證據，**不冒稱實機 DOM 操作測試**。

## 仍未驗證／回滾

系統 Chromium 啟動器找不到實際引擎，預裝 Playwright 也缺 Chromium headless binary；沒有另行下載或切換平台。因此手機 320/375/390/430px、桌面真實佈局、觸控鍵盤、快速切題、瀏覽器重整及 LocalStorage 真實事件、離線 `file://` 與下載仍待實機驗證。實際地坪與施工可行性須有尺寸、設備原廠、必要設施及案例校正，不能以有限候選矩形模型充當現場設計。正式資料未齊，發布持續攔截，未部署正式站。

保留原批次交接與 QA；若程式碼審查不接受 R1，以一般 revert／後續修正保留歷史，不降低正式發布門檻、不覆寫歷史。
