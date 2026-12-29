# GitHub Pages 非正式線上驗收（第二批 R1）

本次只建立流程與驗收門檻；尚未觸發任何 Pages 部署，不變更儲存庫安全、可見性、環境或分支保護。技術總監審查合併後，若要線上驗收，由已授權的管理者操作。

## 線上驗收方式

1. 完成同一成果 PR 的程式碼審查及 CI／Chromium 測試，再依既有授權合併 main。
2. 確認 `Settings → Pages → Build and deployment → Source` 是 **GitHub Actions**，且無自訂網域或正式營運頁面。若未設定，須由管理者確認後手動操作；workflow 不會自動開啟 Pages。
3. 確認 main 已審查版本的完整 40 字元 commit SHA，且無正式設定。從 GitHub Actions 選取 **LaundryLaunch Pages (manual draft-only preview)**（`.github/workflows/pages-preview.yml`），分支只能選 main，勾選 `publish_preview`，並填入 `reviewed_sha`。
4. 待該 run 實際成功，再使用 deployment job 提供的網址。預期網址為 <https://xicloudpaycomtw.github.io/LaundryLaunch/>。Hash 路由與靜態 assets 仍保有 `/LaundryLaunch/` base。

透過 GitHub Pages 驗收的頁面是**網際網路公開可存取**的非正式版，不限本人或公司登入。頁面含 `noindex,nofollow` 以請搜尋引擎不索引；這不是權限控管。所有在前端的資訊必須可安全公開，不輸入客戶、私密價格、成本或內部資料。草稿與 PNG 只能作需求摘要，價格待確認，不等於施工可行性或正式報價。

## 隔離與失敗即停止

- `npm run build:preview` 先檢查正式設定路徑不存在，並驗證 A 方案八款的未核准草稿清單，任何填入的價格、正式聯絡方式、品牌素材、設備照片或規格均不接受。只建置並驗證 `apps/public-estimator/dist`，不將離線管理、測試 fixture 或正式設定打入輸出。公開資產允許清單只有入口 HTML 和 JS/CSS。非正式版固定插入 robots noindex；workflow 另外將精確 main SHA 注記在 HTML。
- 一般 PR CI 只能做測試與舊的本機下載 artifact（可包含分離的獨立離線工具），**不部署**。線上驗收使用官方 upload-pages-artifact，只上傳公版 dist，不使用本機預覽 artifact。
- 手動驗收 workflow 使用與正式 workflow 相同的 `laundrylaunch-pages` concurrency，並拒絕非 main、未勾選、SHA 不符、shallow checkout、無法確認 Git 或遠端 main 的情形。只要 `config/public-release.json` 存在（包含無效檔、目錄或符號連結），或目前 main 完整歷史中曾加入正式設定，就停止 preview。部署前再抓取 main，且確認遠端仍等於已審查 SHA。
- 部署 guard 只讀官方 Pages/Actions API 與此專案的官方公開網址。要求 Pages 採 Actions source；若網站目前可存取，必須有本工具注入的明確 preview SHA/noindex 標記，且對應本 workflow 過去成功的 main 手動執行，否則拒絕覆蓋。首次網站 404 只有在官方 Pages metadata 尚無 built 狀態（null／未提供）時才允許。任何未知／失敗狀態均停止而非猜測。現有 production 工作流未更改。
- 共用 concurrency 保證這兩套工作流彼此不並行部署；部署前再次核對 main 是防過期版本的檢查，不等於能在任意外部工具修改 Pages/分支的同時取得原子全域鎖。請勿另行部署到同一 Pages 站點。

## 如何停止、回滾或改正式版

- 尚未部署時不觸發 preview workflow 即可。若已發布並希望下線，由有權限的管理者使用 GitHub Pages 的 unpublish/關閉功能；僅停止新 workflow 並不會移除已發布的內容。管理者操作需另外確認，本次工作不包含下線或變更設定。
- Preview 修正只走普通 PR。若要回滾驗收內容，使用正常 revert PR 並審查新的 main SHA，以同樣人工方式觸發；不直接部署舊 branch/舊 SHA，不強推。
- 一旦公司正式設定、素材、價格、各項驗證與實地案例核定，透過原本嚴格正式發布門檻 `pages.yml` / `check:release` / `verify:release` 流程。未核准正式資料不能用草稿通過正式 gate。正式設定出現後，不再允許 preview；即使未來移除設定，也不自動恢復草稿，以免覆蓋正式營運版。

參考：[GitHub 官方自訂 Pages 工作流程](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)、[官方 Pages REST API](https://docs.github.com/en/rest/pages/pages)、[官方 Actions run REST API](https://docs.github.com/en/rest/actions/workflow-runs)。

## 2026-12-29 已部署基線
技術總監已合併第二批 R1 並完成一次人工 opt-in 的 draft-only preview： [run 52471491250](https://github.com/XiCloudPayComTw/LaundryLaunch/actions/runs/52471491250) 為 workflow_dispatch completed/success，head 522f1b1e38fb31d64da53719f4ccf6800948983e。使用者以實體 iPhone 驗收回報三項互動問題。第三批只提交新 PR；既有網址仍為先前版本，待審查、合併、依同一安全 gate 明確運行新 reviewed main 之 preview 后才更新。未變更正式工作流、GitHub Pages 設定、費用及權限。不能以本機或 PR CI 通過宣稱現有線上網址已更新。
