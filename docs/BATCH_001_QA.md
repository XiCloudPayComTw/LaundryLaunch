# 批次 001｜獨立品質驗證

**結論：可交程式碼審查；不通過正式發布門檻。** 本批沒有正式估價、正式品牌素材、已核對的台灣交付機型規格及實際店面校正。沒有部署、沒有對外價格，不能將合成案例當成施工驗收。

## 執行及結果

在乾淨隔離工作目錄先從相同 lockfile 安裝，再複製整合原始碼檢查。Node 24.24.0、npm 11.21.3、Vite 8.4.6。

| 實際命令／驗證 | 結果 |
|---|---|
| `npm ci --no-audit --no-fund`（可寫本機 cache） | exit 0；安裝 137 個 packages，約 3 秒。npm 有執行環境及 install-script 提示，未變更全域設定或另行許可。 |
| `npm run typecheck`、`npm run lint` | exit 0；初次快照的未使用 import 已修正後重跑。 |
| `npm test` | 33/33 通過，7 suites，0 fail／skip，約 0.615 秒（Node runner）。 |
| `npm run build:public`、`npm run build:offline` | 皆 exit 0；公開預覽 3 個檔，離線管理單一 HTML。 |
| `npm run verify:bundles` | exit 0；預覽中無離線管理、合成 fixture 標記、JSON、source map 或正式設定路徑。離線 HTML 無外部 script 與 stylesheet 引用。 |
| `npm run check:release`（缺正式設定） | exit 1，`RELEASE_BLOCKED`，符合預期。 |
| `npm run build:release --workspace @laundrylaunch/public-estimator`（直接 Vite release） | exit 1；不能繞過正式驗證，沒有 `dist-release`。 |
| `npm run check:release`（僅在隔離目錄放入完整合成 `test` 設定） | exit 1，明示設定不是 production；測畢移除隔離測試檔。正式 repository 未放測試設定。 |
| Vite Preview＋本機 HTTP GET `/LaundryLaunch/` | 讀回建置入口，JS/CSS 指向正確專案 base。僅伺服器／靜態入口，不是瀏覽器成功執行。 |

預覽快照：HTML **692 B**，CSS **15,468 B**，JS **372,022 B**。離線管理 HTML **468,430 B**（SHA-256 `c17ef7faeb66362bd0dde0fd7d0e4a5e9391ffeef085f593043652d6aca47dae`）。以上是本批本機 build 證據，非 Pages deployment 或 GitHub Actions 成績。

## 已驗證的範圍

- **資料／估價：** 草稿只含八款指定機型與 pending 欄位，HST 為單烘；拒絕未知欄位、過大或無效 JSON、重複 ID、無效稅率／權重／氣種；缺任何必要金額不出價。合成案例獨立加總全部 11 模組，檢查實體台數、含稅／未稅只課一次、人工／運輸部分區域差、最低費只計適用項及 ±10% 向外 5 萬取整。
- **保守空間：** 20／100 坪界線、10% 不重扣、不影響工程計價坪數、同面積狹長最小邊不足、單排／雙排、維修入口、中島兩側／端部、室內水塔占位及室外／屋頂不扣室內面積、超量／缺必要附屬設施／不相容氣種。推薦同輸入可重現，只回一組，候選數有限。
- **問答純邏輯：** 22 縣市／368 鄉鎮市區、桶裝略過接管、天然氣必選、返回修正與狀態重建、草稿 30 日及版本限制、解析儲存時不接受價格／門牌／已移除機型。另讀實際 UI 的 hash route、選項自動前進、按鈕防雙擊、focus 轉移、intro/session 記憶、計時器清理及 reduced-motion 樣式；不是實機操作測試。
- **離線管理：** 共享草稿驗證、有效 JSON 往返、合成 `test` 持續標示測試、拒絕不允許欄位／檔案過大；實際輸出 inline JS/CSS。讀原始碼確認匯入不會因較早讀檔蓋掉最新編輯，下載物件 URL 有清理。未做瀏覽器實際檔案選擇／下載。
- **發布隔離：** PR workflow 僅檢查；Pages 限 main、無設定不產生部署產物；有設定先驗證、再驗證輸出。已讀回 Vite 不整包複製 public/、只發出正式設定引用的已驗證本地圖檔，正式輸出另檢查 allowlist。獨立 QA 未進行正向正式發布。架構代理另在隔離暫存目錄以純合成資料與兩張 68 B 測試圖片驗證 release build 與逐檔位元/白名單：5 檔、未引用 sentinel JSON 未輸出；暫存檔清理，沒有將合成設定或圖片寫入 repository、沒有發布。

## 未驗證與下一批

- 原生環境系統 Chromium 啟動器沒有對應引擎，預裝 Playwright 亦缺 Chromium headless binary。未下載／切換平台，因此 **320／375／390／430 px 與桌面實機畫面、鍵盤與觸控、畫面重整後實際續用、DOM 焦點、動態、`file://` 啟動與 JSON 下載** 未驗證。靜態 CSS、Node 純邏輯及 HTTP 讀回都不等同上述驗收。
- 下一批先在真實瀏覽器跑兩迴路：桶裝＋手動、天然氣＋推薦，再驗證返回/修改、30 日期限、禁用儲存、快速點擊、減少動態、桌面及四種手機寬度、離線斷網匯入／匯出。新增授權品牌素材、實際設備與工程價格、機電清距及案例校正後才做正式發布驗收。
- 回滾：本批尚無對外部署。若未合併且驗收失敗，不合併該批；日後若已合併需撤回，用一般 revert PR 還原並跑相同 CI，不覆寫 Git 歷史。若已發布，另驗證上一版已核准設定及對應產物，不能靠回滾關閉安全門檻。

## 分工

架構／建置、估價核心、行動版及獨立 QA 由四個原生專業代理並行；QA 使用 GPT-6.2 Sol Extra High。其餘代理設定與本批整合詳情見交接文件。沒有圖片生成或跨執行平台委派。

主代理在合併前工作區另執行 npm run check：exit 0，33/33，雙 app build 與輸出隔離通過；不取代獨立 QA 或實機驗收。
