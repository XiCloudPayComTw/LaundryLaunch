# 技術架構與工程規範

使用 React + Vite + TypeScript + Bootstrap 5 + SCSS。React 元件/功能箭頭函式，Router createHashRouter（GitHub Pages 專案 base /LaundryLaunch/）。Bootstrap 5 SCSS 自訂設計 token，不套過度預設樣式。RWD 手機/平板/桌面。不引入 Redux Toolkit、Axios，除非日後有實質需求（純前端優先）。
 
第一批程式目錄（以實際檔案及入口為準）：
- apps/public-estimator：公開 app / routes / feature folders（intro, home, estimate, result, explore, contact）
- apps/offline-manager：獨立離線 app，不進 Pages output
- packages/estimate-core：純 TypeScript domain, validation, space, recommendation, pricing, config schema, unit tests（兩 app 共用）
- config：公開發布設定，測試 fixture 與 debug 入口不得進 production；不保存私有 config。
- assets：授權後本機資源，正式產品圖、風格例圖、logo，圖像優化。
- docs：永久交接（本套文件）。獨立共用結構和小型 hooks；避免過度依賴，不使用 API/DB。
 
狀態管理：表單 state/reducer 或 Context 依需求；純函數計算、memo 到必要程度，useEffect 僅同步外部狀態，依賴完整，cleanup 動畫/事件/計時器/abort；進度 version + timestamp，讀取資料驗證、過期/版本變化清理或遷移，正式估價永遠重算。不要將衍生金額當真實來源。大搜尋可使用有界運算/取消機制，測量後才決定是否 worker，避免同步阻塞手機。

GitHub Actions：PR typecheck/lint/unit/build/必要瀏覽器驗證，合併 main 後以 Pages Actions 構建公開 app（正確 base 路徑及 hash routing），正式發布門檻見 CONFIG_RELEASE。離線 app 可獨立 build 為免後端可本機執行的靜態工具，須驗證 file:// 或提供明確離線啟動方式，不得混入公開 artifacts。初期先驗證 env 與依賴鎖定，README 記錄實際命令；未確認 Pages 設定前不宣稱已部署。

## 第二批
分離公開 app、離線 app、估價核心；維持先前 CI/發布流程與唯一成果 PR。公版草稿遷移使用穩定型號 ID，候選配置重驗不依賴價格；避免同條件在 render 重複搜尋。Canvas 本機匯出 PNG；Blob/URL 生存週期與下載失敗處理。離線 app 以共用 schema 表單編輯及試算，獨立單檔發佈。PR CI 加獨立 Playwright headless Chromium 真實 DOM 檢查及非正式預覽 artifact；正式 Pages gate 保持 fail-closed。
