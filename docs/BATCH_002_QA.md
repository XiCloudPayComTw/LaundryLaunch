# 批次 002｜獨立品質驗證

**結論：隔離本機工程檢查通過，正式發布仍 HOLD。** 採使用者 2026-12-28 核定的 A 八款型號，不代表實機尺寸、能源、照片、價格、品牌與案例校正已核定。保留第一批及 R1 測試文件；本頁只記本批證據。瀏覽器結論以對應 PR head 的實際 Chromium CI 結果為準，不能以測試清單、HTTP 或單元執行代替。

## 實際執行：隔離 Dot 原生環境

Node v24.24.0、npm 11.21.3、Vite 8.4.6、Playwright test 1.66.1。從新隔離快照安裝同一 lockfile，不帶原工作區 node_modules、dist、設定或正式資料。

| 驗證 | 實際證據 |
|---|---|
| `npm ci --ignore-scripts --no-audit --no-fund` | exit 0，140 個套件，約 2 秒；未執行套件 install scripts。 |
| `npm run check` | exit 0；TypeScript、ESLint、測試、兩個 Vite build、輸出隔離。**63/63**、13 suites、0 fail/skip（Node runner 約 0.774 秒）。原 50 項保留覆蓋，機型期望同步 A，再加 13 項。 |
| `npm run pack:preview` | exit 0，只產出 5 檔：本機開啟說明、公版 HTML 692 B、JS 392,499 B、CSS 16,823 B、獨立離線 HTML 516,800 B。離線檔 SHA-256 `91ab020b164e17c4159bebd526717b282b865b1189942d0a33a997d21c1ce721`，與 build 逐位元一致。 |
| 預覽包以僅綁 loopback 的 HTTP 靜態服務讀取 | `/LaundryLaunch/`、JS、CSS 均 HTTP 200；JS/CSS 與預覽包逐位元一致，含 A 八款及待確認說明，無合成 fixture、離線編輯器、正式設定路徑。這不是瀏覽器執行測試。 |
| 沒有正式設定時 `npm run check:release`、直接 public workspace release build | 各 exit 1、RELEASE_BLOCKED，未產生 dist-release。 |
| 隔離目錄暫放合成 `test` 設定，執行 `npm run check:release` | exit 1、正式設定未通過；測後移除，未寫入專案設定或公開 preview。 |
| `npm run test:e2e -- --list` | 可發現 11 項、兩個 spec；僅為清單，不代表已跑。Dot 原生 Chromium wrapper 的實際可執行檔缺失，未本機下載或替換工具。PR CI 使用官方 Playwright Chromium 安裝及實際 E2E 步驟。 |

## 增量測試與安全覆蓋

- **A 目錄／資料遷移：** 精確八個 ID/型號/類別，HCT 三款、HSG 兩款新 ID 不復用原 EQ-001～005，HTT30／WD6 保留既有 ID；全規格、資產與價格保持待核。退役 ID 或舊型號正規化後的變體仍拒絕匯入或估價。HSG 候選於合成測試為一洗一烘、單一實體工程台，保留 HTT30 雙烘／WD6 共用槽原語義。不把合成機電旗標當原廠資料。
- **舊草稿及預檢：** 退役/未知機型無別名，不默默換品；其餘台數與地區、坪數、瓦斯、水塔、裝潢保留。恢復舊結果須回到設備步，重存仍保留需重新確認標記。R1 面積／能源 known-invalid 先攔截、unknown pending 及結果重驗不變。單一工作階段同條件重用預檢，坪數、推薦裝潢、設定版或設定參考變動重算。
- **離線：** 欄位型別、空白與零、可讀差異、不可覆寫的基準、JSON 正常往返、無效 schema/負值/非允許欄位／prototype 等輸入拒絕。草稿/測試的表單更改不能自動升格 production；更改規格撤銷其相關核准。保留 Editor 臨時/本機資料與已驗證下載安全區隔，公開包無管理入口、fixture 或 JSON。
- **PNG：** 純模型檢查 draft/test 即使取得合成 range 或偽 ready 仍無金額、未核准品牌圖或聯絡資訊；經完整 production gate 且 ready 才反映含稅區間，不是正式報價。台北日期、設備與台數、範圍、現勘提醒俱在，中文及長型號用量測寬度分行，不切斷組合 emoji。

## 真實瀏覽器 CI 的範圍與限制

`tests/playwright.config.ts` 零重試、預覽伺服器只綁 127.0.0.1；CI 指令為 `npm exec --no -- playwright install --with-deps --only-shell chromium` 與 `npm run test:e2e`。測項包含桌面 1280px 及 320/375/390/430px 真實 DOM、無橫向溢出、可觸控制、下拉、自動前進、返回、重整、模式切換、快速防跳題、開場/reduced motion、退役機重選。PNG 下載讀實際二進位 IHDR 及 canvas 文字，確認 1080×1920 下限、長清單加高、draft 不繪出金額。空間已知無解用隔離／僅 loopback 的合成設定啟動實際 Wizard，不改正式 release 設定，不混入 preview artifact。離線工作台在 Chromium `file://` 測試編輯、差異、備份、有效／舊版／無效匯入、JSON 下載、內部試算與禁用 LocalStorage 的備份降級。

### 第一次遠端真實 Chromium 執行（已知測試定位器缺陷）

- [Run 52256800080](https://github.com/XiCloudPayComTw/LaundryLaunch/actions/runs/52256800080)／[Job 161600783530](https://github.com/XiCloudPayComTw/LaundryLaunch/actions/runs/52256800080/job/161600783530) 的官方 Chromium 安裝成功，實際瀏覽器共執行 11 項，5 通過、6 失敗。通過：兩項離線 file://（欄位、有效／無效匯入、備份及下載，以及 LocalStorage 拒絕降級）、舊型號草稿恢復／再選擇、開場／減少動態、隔離合成設定已知空間無解守門。
- 六項完整手選（五個寬度）及快速切題／推薦模式均在相同坪數選單定位器失敗：`getByLabel('實際可使用坪數')` 非精確字串同時匹配名為「實際可使用坪數是多少？」的 region 及目的 select，Playwright strict mode 拒絕操作。這是測試定位問題，尚未走到該六項後續驗證；不視為手機全程或 PNG 下載已通過，也不跳過原有斷言。
- 針對性修正：縣市、區域、坪數以所在問答步驟內的明確 `combobox` role 和 exact 可及名稱定位；依實際按鈕題目文字與 `aria-label` 檢視相鄰選項，對按鈕採 exact 或題目標題前綴、台數輸出採精確標籤。不更動產品原始碼、測試個數或取消驗證。靜態檢查通過後交總監在同一 PR 的新 commit 核對完整 E2E，結果未預先宣稱。

實際 CI run／job／artifact 連結請核對同一 PR head 的 Checks 與審查回報。即使 Chromium 通過，仍不等同於實體手機 iOS Safari/Android Chrome、Web Share 系統面板、所有桌機字型、照片／正式聯繫與價格驗收。確實場地／安裝可能性需工程丈量與案例校正；Dot 不合併。技術總監可審查後合併程式碼，正式發布另須保留完整獨立門檻及授權。將一般 revert PR 作回滾手段，保留歷史，不降低發布門檻、不 force push。

分工：架構與離線、核心、獨立 QA 使用原生 GPT-6.2 Sol Extra High；公版 UI 使用原生 GPT-6.2 Sol High。未啟動跨平台委派、圖片生成或付費 API。

## 第二批原始版的最終遠端驗證

上述定位器修正後，對應提交 `97ee1d7e5827ce016c9733b8cc6993dff217561e` 的 [Run 52257319852](https://github.com/XiCloudPayComTw/LaundryLaunch/actions/runs/52257319852)／[Job 161602462972](https://github.com/XiCloudPayComTw/LaundryLaunch/actions/runs/52257319852/job/161602462972) 實際成功：63/63 單元及 11/11 真實 Chromium（9.9 秒）。這是修正前一節測試定位器後的完整流程證據，並非下節 R1 新提交的結果。

## 第二批 R1｜同版本試算失效、非正式驗收 Pages 安全修訂

**本機實際工程及 Chromium 回歸通過，正式發布仍 HOLD；新 workflow 本次沒有觸發 Pages 部署。** 本次保留原 63/11 項覆蓋，增加 6 項單元、1 項真實離線 E2E，強化原五寬度問答、頁面／PNG 預覽標記驗證。正式發布規格、價格、品牌等仍未核准。

### 隔離環境實際執行（2026-12-28）

| 驗證 | 實際證據 |
|---|---|
| 全新快照，`npm ci --ignore-scripts --no-audit --no-fund --offline` | exit 0；同 lockfile、已取得的套件快取重新安裝 140 套件，約 2 秒。Node 24.24.0、npm 11.21.3。 |
| `npm run check` | exit 0；typecheck、lint、**69/69 單元**（14 suites、0 fail/skip，Node runner 約 0.778 秒）、兩 app build、輸出隔離。 |
| `npm run build:preview` 與 `npm run pack:preview` | 各 exit 0。供未來 Pages 使用的公版 dist 僅 3 個一般檔案：HTML 745 B、JS 392,833 B、CSS 17,174 B，含 robots noindex,nofollow。5 檔下載預覽套件另含獨立離線 HTML 517,564 B 及本機使用說明；離線 HTML 與 build 逐位元一致，SHA-256 `98abe8f620747d3bc6be49d357e60399c2abd1f9dffc5b7d364c69aeb5096d59`。離線 HTML 不在未來 Pages upload 路徑。 |
| 實際 Chromium 158.0.8127.0，Playwright 1.66.1 | **12/12 PASS，15.9 秒，2 workers、零重試。** 使用 Dot 原生環境已驗證的獨立 Chromium 執行檔，以僅隔離快照內的臨時 Playwright config 指定 executablePath；不修改已提交的正式 CI Playwright 設定，不重新下載，也不建立新的外部協作或委派。此為真實瀏覽器，非 mock DOM；它不是本 R1 PR 的官方遠端 CI。 |
| 公版三檔靜態檢核 | 實際 JS/CSS/HTML 無離線管理標記、合成 fixture marker／版本、合成素材、測試電話、測試來源及正式設定路徑；有「非正式驗收版｜非正式報價／價格待確認」。無設定 JSON、source map、照片、離線或其他檔案。另在隔離快照以合成 40 字元 SHA 重新建置，實際 HTML 含完整 revision meta 與 noindex；JS/CSS 和先前公版逐位元一致。這是 marker 正向功能測試，不是實際已審查 main 或發布授權。 |

新增與加強的實際測項：
- **同版本試算：** 真正 `file://` 載入明標 test 的合成設定，進行第一次試算後，保持試算分頁開啟，匯入相同 configVersion、不同合成設備價的合法設定。監聽實際 DOM 變更，匯入成功提示出現時不得同時保留舊結果；讀回確實沒有殘留，重新計算得到不同且符合合成 fixture 的區間。坪數／台數更改立即撤下結果；把輸入改回前值也不能復活之前的快照。實際表單改價、已載入基準備份與目前 JSON 逐項相等各自預期、非法同版本匯入不改動有效設定或基準，再試算得到與覆寫前一致結果。重設後舊結果消失，兩個下載皆為 A draft，試算只顯示 pending、無金額。純 scope 測試另核對資料身份、workspace revision、input revision、實際條件與台數。
- **公版／PNG：** 320/375/390/430px 與 1280px 完整手選流程，每步、首頁、恢復、開場與了解頁實際找到明確的非正式驗收標記；390px 結果頁即時改為 844px 橫向再回 390px，均無橫向溢出、價格 pending 未失效。PNG 實際下載位元組含 PNG magic/IHDR、1080 寬、1920 以上高、長清單自動加高；實際 Canvas fillText 包含同一非正式驗收標記、規劃摘要與價格待確認，不含測試金額。純模型另核對 draft/test 標記與正式核准狀態分離。
- **Pages 安全：** 新單元對原生 guard 實際驗證 main 手動 dispatch＋opt-in＋完整相符 SHA 的必要條件、PR/push/非 main/錯誤 SHA 拒絕；精確 A draft 且所有價、區域係數、品牌聯絡及素材未核准；test、production、任何填入價格（包括零）等拒絕。用新的暫存目錄和真正 Git commit 驗證目前或歷史曾有正式設定路徑（即使其後刪除）拒絕；空文件、型別不同設定、目錄、壞連結均拒絕。已存在 Pages 來源、公開網址、舊 preview marker/noindex、對應成功 main 手動 workflow metadata 的 guard 皆有正負測試，不以 GitHub 現況假資料冒充實際連線。

### 獨立安全 CLI 負向與隔離正向對照

在獨立快照，未更動 repo 真實設定或提交任何合成資產，以下皆為實際 exit code：
- 缺正式設定：`npm run check:release` 與直接 public workspace `build:release` 皆 exit 1、RELEASE_BLOCKED。
- 放入既有合成 test 設定：`check:release` exit 1；`build:preview` exit 1。另建立完整符合 production gate 形狀的**純合成、禁止發布**設定及一個純色 SVG 測試素材作正向對照：`check:release` exit 0（僅證明正式 gate 獨立運作）；同一設定路徑的 `build:preview` 仍 exit 1、PREVIEW_BLOCKED。測後移除該隔離資料；未執行任何正式部署或正向正式 build，沒有 dist-release。
- `node scripts/check-pages-preview.ts` 以非 main、拒絕 opt-in、審查 SHA 與觸發版本不一致的環境分別執行，三者皆 exit 1 且為預期 PREVIEW_BLOCKED，均在 Git 歷史及遠端讀取之前阻斷。

### 發布邊界

獨立源碼檢視：新 Pages workflow 只有 `workflow_dispatch`，默認 opt-in=false，必須是已核對 main SHA；PR CI 只建置／驗證／下載產物，不部署。新 workflow 與既有正式 release 共用部署 concurrency group，build 前與 deploy 前核對目前 main 和正式設定歷史，僅上傳 `apps/public-estimator/dist` 的草稿公版；正式設定與正式 dist-release 邏輯未降低。未實際執行授權 workflow、遠端 Pages 設定／現站 API 或 `actions/deploy-pages`，不宣稱已成功部署、已開啟 Pages 或已確認現站狀態。正式站點不明則 fail closed；實際 Pages Source、環境核准、目前 main 及現站狀態仍需未來人工授權後由 workflow 驗證。robots noindex,nofollow 只是搜尋引擎提示，**不提供隱私或存取限制**；若未來授權發布，任何知道網址的人都可能瀏覽公版草稿。私有離線工作台只走下載使用，不可上傳至公網。

R1 新提交的官方 Chromium GitHub Actions 結論仍以總監核對實際 PR head/run/job 為準。實體手機 Safari／Android、真實案場及公司正式資料仍待驗，沒有使用 ChatGPT Work／Codex、ImageGen、外部 API（測試 guard 無外部連線）或額外子代理。
