# LaundryLaunch 協作規範

- 使用繁體中文撰寫人員交接文件、PR 摘要及面向台灣使用者之介面。
- 起手先讀 README、docs/HANDOFF.md、docs/DECISIONS.md 及本次涉及的專項文件；以最新明確決策取代歷史草案，不復活取消需求。
- 使用 React + Vite + TypeScript + Bootstrap 5 + SCSS；React 元件與功能使用箭頭函式；React Router createHashRouter，GitHub Pages 專案路徑。
- 功能分層、元件化、模組化，各頁面及功能使用各自子資料夾。共用元件/邏輯/樣式/工具抽離；避免過度工程化及無必要套件。
- 遵循 React Mount/Update/Unmount 生命周期，正確使用 useState、useEffect、useRef、useMemo、useCallback 與自訂 Hooks；依賴項正確、事件/計時器/動畫/請求 cleanup，避免競態、重複事件、無限渲染與不必要 API。僅有明確需要才使用 Redux Toolkit 或 Axios。
- Mobile First、全站 RWD；流暢但節制的轉場、骨架、互動回饋；不可見或卸載後不得持續運算；支援 reduced motion。
- 共用純 TypeScript 估價引擎；禁止公開端匯入設定、管理入口、後端、DB、客戶照片上傳。
- 價格、尺寸、來源及狀態不可混用或捏造。未確認欄位以 null / pending 表示，禁止用零或範例價冒充正式報價。純前端發布的設定一律視為可讀，不提交敏感資料。
- GitHub Actions 自動建置、驗證與 Pages 部署；PR 驗證而不自動部署，合併至 main 且發布門檻通過才正式對外。技術總監經使用者授權，可於成果 PR 實際程式碼審查、CI／可驗證測試通過、重大缺失已解決後自主合併；執行代理只提交成果 PR，不自行合併。禁止 force push，正式價格、設備規格、品牌及發布門檻不因此放寬。
- 每批開發採小而可驗證的 PR，更新專項文件、HANDOFF、DECISIONS（有決策變更時），清楚列測試、風險、下一批與未完成。Issue 用於待辦，不代替永久交接文件。
- 不宣稱估價等於施工可行性；不產生配置平面圖。不要引用未確認的品牌/售價/尺寸；產品圖需確認型號及可公開使用權。
