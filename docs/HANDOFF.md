# 永久交接：現況與下一批
2026-12-28 第一批：React/Vite/TS/Bootstrap 5/SCSS 工具鏈、公開估價流程、共用估價引擎及獨立離線設定工具。尚未正式部署，並無任何核准正式價格、完整實機規格或正式品牌素材。實際測試及限制見 [第一批 QA](BATCH_001_QA.md)。

下一批：
1. 以實際桌面與手機瀏覽器驗收，核對回上一題、重訪恢復、觸控、動畫、鍵盤操作、無橫向溢出。
2. 確認公司正式品牌、完整設備型號、尺寸、Energy / 機電適用性與授權素材、工程及價格資料；透過離線管理逐項驗證。
3. 補齊完整視覺化管理、PNG、正式聯繫及 10–20 個實際案場校正目標；不使用私人客戶資訊當公開示範。
4. 確認發布設定及 Pages 環境後才進行正式部署；不得發布未核准價格。
 
待取得與核對：
- 正式公司名稱、LOGO向量檔、LINE官方連結、電話。現公司官網可見電話04-2229-2968，但新網站是否沿用待確認。
- 8款設備完整型號、版本、尺寸及實拍素材；以最新 HCG/HST/HTT30/WD6 八款為唯一初始型號；本地版本與原廠資料仍須確認。資料來源另見設備表；尚未下載/使用素材。
- 所有估價專用價格、工程基本/設備/坪數/最低費、稅標記、區域分拆、裝潢工項、必要設備尺寸與金額。不可把早期展示數值當正式價。
- 案例與尺寸校正、長寬比例、桌端清距、機電空間、設備相容性、水塔容量級距、大坪數推薦效率；需驗證後才發布。
 
每個PR更新：日期/版本、實作範圍、實際測試、未完成、風險、下一步、可核查 commit/PR、回滾要點。需求變動同步專項與 DECISIONS。技術總監經授權，實際審查與測試通過且無重大未解缺失後才可自主合併；執行代理不自行合併。回滾透過 revert PR 或採用前一已驗證提交，不強推、不覆寫 Git 歷史。


## 第一批執行及驗收（2026-12-28）
- 架構/工具鏈/離線管理：GPT-6.2 Sol Extra High，Node 24.24.0/npm 11.21.3、lockfile v3、分離 Vite app、CI 與 fail-closed Pages 門檻。離線管理成單一 HTML，但未實機 file:// 驗收。
- 估價核心：GPT-6.2 Sol Extra High，純 TS、可驗證 draft/test/production schema、確定性有限候選推薦、保守空間及十一模組。行政區關聯由公版 UI 驗證；核心使用縣市及非空區名定位，非行政區工程價格差異。正式規格及校正缺失時阻擋報價，不認定施工可行。
- 公開前端：GPT-6.2 Sol High，雙入口與一次可略過開場、六階段逐題、手選／推薦、返回、30 日儲存、價格待確認；內政部國土測繪中心公開靜態地區表 22 縣市／368 鄉鎮市區（資料來源及授權見 areas.ts）。圖片和正式品牌待補。
- 獨立 QA：GPT-6.2 Sol Extra High，在隔離工作目錄驗證 lockfile、typecheck、lint、33/33 單元、兩 app build、輸出隔離與負向發布 gate；主代理另跑 npm run check exit 0。架構代理另外在隔離合成前置測試確認完整設定只輸出明確引用資產，與 draft 預覽分離。未對外部署。
- 四位原生代理，沒有跨平台委派、圖片生成或額外付費工具。正式設定尚不存在；CI 在 PR 上驗證；main 缺正式設定時跳過正式 build 及部署。公開 repo 僅合成測試 fixture，不匯入公開 bundle，不包含內部真實價格或客戶資料。
- 交付 PR 供技術總監審查；遠端 Actions 需核對該 PR 的實際 head 與 CI 結果，不能以本地成功冒稱遠端成功。未實機檢查 320/375/390/430px 與桌面、實際輸入/滑動/鍵盤、file://，必須後續補驗。

## 第一批 R1（2026-12-28，既有成果 PR 修訂）
- 按原審查意見增加純 TS 設備配置前置檢查及推薦候選前檢。獨立於價格、地區係數和裝潢；已知幾何／清距／能源不相容優先阻擋，缺規格僅待確認，不認定實際施工可行；結果及推薦共同重驗。無價格不會蓋過已知衝突。
- UI 改用 20–100 坪共 81 個整數下拉，自動前進、返回保留、區間外人工諮詢。前進、恢復草稿、返回修改、直接跳轉及結果均由配置 guard 重驗。未知只可顯式接受非正式需求摘要；不能出正式價格。草稿設定版本 draft-2026-12-28.2。
- 型號交接衝突：最新明列完整 HCG／HST／HTT30／WD6 八款仍作待核原型；曾列 HCT／HSG 的規格基線與其不同，尚待專案負責人／技術總監確認實品及功能分類。不當別名、不推定具體規格；通用下洗上烘資料模型以合成案例覆蓋槽數與實體台數，並非確認真品。
- 本次沿用三位原生專業代理：核心與 QA GPT-6.2 Sol Extra High、前端 GPT-6.2 Sol High。沒有重跑架構、ImageGen、跨平台委派或額外付費工具。保留上一版與原 PR；CI／lockfile 不變。
- [R1 獨立 QA](BATCH_001_R1_QA.md)：原 33＋新增 17＝50/50 項，乾淨 npm ci、typecheck、lint、兩 build、bundle isolation 與三個負向 release 檢查通過。實際桌面/手機與 file:// 仍未驗，遠端 CI 取本次修正 head 的實際 Actions 結果。正式發布仍 HOLD。回滾保留歷史，以原 commit 為基礎提出 revert PR，不強推。


## 第二批（2026-12-28）
- main 已包含第一批與 R1，過去 B 草案由現行 A 方案覆蓋；HCT020/030/040、HSG030/050、HTT30、WD6-11/18 是初始八個型號名稱。新五個 stable ID 不沿用已退役身份，舊草稿安全保留其他條件並要求重選；舊設定需重新確認。草稿 .3，所有規格、照片、能源、實際估價價格仍未核准。[原廠候選資料](EQUIPMENT_CATALOG.md) 只供追溯，不進 runtime；不得將候選或合成資料當實品。
- 共用估價核心維持 R1 配置前檢、推薦與計價。共通缺項時無需重複枚舉全部候選；原生合成差異測試 648 條件／1,296 個預檢和推薦，結論等價（排除實際嘗試數）。草稿 20/40/70/100 坪 native Node paired median 3.126→1.786ms；不是手機量測。完整合成案例僅小差，不聲稱加速。前端同條件 memo 合成檢查 48→1 次，不等於真實設備效能。
- 離線視覺化工作台分段欄位、差異、驗證、匯入/備份/匯出、本機儲存降級及試算，獨立 single HTML，不進公開 bundle；工作台本身不授予正式發布權。
- 公版提升手機、適用範圍、保留安全預檢，原生 Canvas 產生 1080×1920 以上手機 PNG。正式未核時明確非正式需求摘要，不含價格或冒充未確認品牌／聯繫；不載外部字型或照片。依裝置內建中文字型顯示，實體裝置字形與分享面板另驗。
- 4 位原生 GPT-6.2 Sol 代理：架構、核心、QA Extra High，公版 UI High。QA 隔離 npm ci 140 packages、63/63（原50+13）／13 suites、雙 build、預覽5檔／離線單一HTML；root npm run check exit0，正式 gate 負向驗證通過。真實瀏覽器 e2e 11 項，Dot 本機無引擎，已配置官方 GitHub Actions headless Chromium；結果以該 head 實際 CI 為準，詳見 [第二批 QA](BATCH_002_QA.md)。非正式 preview artifact 僅本機使用，沒有部署。
- 下一批：根據實際遠端 browser E2E 與使用者預覽驗收，補實體 iOS/Android/鍵盤與字型/分享、公司正式素材聯絡方式、實機完全版訂購碼與尺寸、能源清距及案例校正、正式計價資料。正式發布另有公司完整核准與 release gate，不因 PR 合併而放寬。回滾使用 revert PR，不覆寫歷史。

## 第二批 R1（2026-12-28，原 PR #3 定向修訂）
- 使用者轉向 GitHub Pages 非正式線上驗收，不再要求本機 Python/CMD 預覽；本批只準備安全流程，不代為合併、不部署。正式 release gate 與 A 八款皆保留。
- 離線 ManagerTrial 的結果附實際 immutable 設定參照、workspace revision、試算條件 revision 與實際輸入 identity；render-time guard 不讓舊結果先閃現。合法同版匯入、修改、重設、工作區及試算輸入變更立即失效；非法匯入保留有效設定。匯出目前設定／備份載入基準分開，既有試算、備份與匯入權限不變。
- 公版各步、開場、結果和 PNG 顯示「非正式驗收版｜非正式報價／價格待確認」；draft-only preview 不得去除正式門檻或填假價。正式公司規格、品牌、聯繫、價格及案例校正仍需核准。
- 新獨立 `pages-preview.yml` 只允許 reviewed main exact SHA、明確公開驗收 opt-in 的 workflow_dispatch，與正式 Pages 同 concurrency；查 main 歷史缺正式設定、部署前再查 main 與現有 Pages 是否先前成功的 preview，無法確定即停止。Preview artifact 只含公版 dist；既有本機 pack 與正式 release 隔離，不把離線工具/測試/設定/價格混入線上 artifact。詳細見 [Pages 預覽](PAGES_PREVIEW.md)。
- 只續接原 GPT-6.2 Sol 架構/離線與部署 xhigh、UI/PNG high、獨立 QA xhigh；核心不重啟，Work/Codex/ImageGen 0。保留前批 63/11 回歸，R1 新增 stale trial、JSON backup/current、各步標示與 PNG、preview guard/artifact 驗證。獨立本機 Chromium 使用已驗證原生 cloud 真實 Chromium 158，不冒稱實體手機；最終該 PR head 的遠端 CI 由原 issue/PR 回報。待技術總監審查後才可依使用者授權合併，Pages setup 若需變動由管理者處理，非本輪部署授權。實際正式客戶報價與正式發布 HOLD。

## 第三批（2026-12-29，手機實測修復與視覺深化）
- 第二批 R1 已由技術總監合併至 main `522f1b1e38fb31d64da53719f4ccf6800948983e`；[draft-only Pages 部署 run 52471491250](https://github.com/XiCloudPayComTw/LaundryLaunch/actions/runs/52471491250) completed/success，使用者已從 LINE 開啟實體 iPhone 驗收。第三批由同 main 新 feature branch，不重跑舊批。
- 三項實際回報：首頁 main/問答 heading 青色外框（基線強制程式 focus 路徑且全域 focus-visible）；原生縣市 picker 深灰面板與黑點（黑點確切成因未證實）；開場 CSS 在 100% opacity .18、2 秒 timeout 同時切頁，未完全淡出是實際程式問題。第三批路由與題目定位保留讀屏但區分觸控/鍵盤，客製選單共用縣市/行政區/坪數，手機白色 bottom sheet＋桌面 dropdown，focus/鍵盤/外部取消/背景捲動/長清單及自動前進；開場 animationend＋透明 0 settled frame 再卸載、fallback/skip/reduced motion/背景恢復清理。
- 公版深化首頁雙入口、探索規劃資訊、問答層級、設備數量卡、三裝潢概念及結果/PNG，無實品素材授權前只使用非實品的原創 CSS/SVG 意象。維持明確驗收/價格待確認字樣、正式 CTA 需核准。正式品牌、產品照片與案例不造假、不從別店資料代替。
- A 八款不變，實品訂購版本、尺寸/容量/清距/能源、11 模組費用和區域/稅、必要設施與水塔、三裝潢費用及案例校正均未核准。缺項導致 draft 預期 pending 而非已驗證錯誤；正式計價 gate 不放寬。新增離線資料就緒缺口清單、金額/每台/每案/每坪口徑和含稅標記、包價拆項避免重複、試算檢視；保留有效匯入/匯出/備份及 R1 stale result identity 防護。公開 bundle 不含合成價格、離線工具或正式設定。
- 四位 Dot 原生指定 GPT-6.2 Sol 架構/核心/QA Extra High、前端 High；未使用 ImageGen、ChatGPT Work/Codex/外部 AI API。實際測試與限制見 [第三批 QA](BATCH_003_QA.md)；CI 真實引擎與使用者實體 iPhone/LINE 驗收分開，Linux WebKit 模擬不是實體裝置。新 PR 待技術總監複審與合併，另依 reviewed main 人工 opt-in 更新既有 Pages；執行代理未部署。正式報價仍 HOLD。
