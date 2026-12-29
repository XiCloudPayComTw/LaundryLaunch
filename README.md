# LaundryLaunch

自助洗衣展店建置費用初步估價平台。優先完成手機版估價流程、共用估價引擎及獨立離線管理工具；探索頁僅提供已核實的規劃資訊，不是正式案例展示。網站為純前端，不提供登入、DB、照片上傳或公開設定管理。

## 永久交接索引
- [AGENTS.md](AGENTS.md)：AI 與工程協作規則（每次開工必讀）
- [產品需求與決策](docs/PRODUCT_REQUIREMENTS.md)
- [估價及空間規則](docs/ESTIMATION_RULES.md)
- [設備規格與素材來源](docs/EQUIPMENT_CATALOG.md)
- [UI/UX 設計規範](docs/DESIGN_SYSTEM.md)
- [架構及工程規範](docs/ARCHITECTURE.md)
- [設定與發布流程](docs/CONFIG_RELEASE.md)
- [驗證與驗收](docs/TEST_PLAN.md)
- [開發進度與交接](docs/HANDOFF.md)
- [決策變更紀錄](docs/DECISIONS.md)
- [非正式 Pages 驗收](docs/PAGES_PREVIEW.md)
- [第三批 QA](docs/BATCH_003_QA.md)

## 開發與驗收
兩個靜態應用與共用 TypeScript 引擎：`apps/public-estimator`（公開估價介面）、`apps/offline-manager`（獨立離線設定工具）、`packages/estimate-core`（設定驗證、空間／推薦／計價）。Node 24.24.0、npm 11，依賴使用 `package-lock.json` 鎖定。

```sh
npm ci
npm run dev:public
npm run dev:offline
npm run check
```

`npm run build:public` 及 `npm run build:offline` 分別建置，不把離線管理或測試設定混入公開 Pages 成果。開發預覽使用 draft 設定，不輸出正式價格；正式發布使用 `npm run check:release` 與 `npm run build:release`，缺少核准完整設定及對應授權素材時一律阻擋。尚不具備正式估價／施工／正式網站發布條件。

公開 Repo 不得提交真實進貨成本、私人資料、密鑰、未授權素材或離線私有設定。正式估價數值須經公司驗證。技術總監在實際品質審查、CI／可驗證測試通過且無重大未解缺失後，可依既有授權合併成果 PR；執行代理不自行合併。正式發布另有門檻，不因合併而自動核准。

第二批以 A 方案八個型號為唯一初始目錄（完整實品資料仍待確認），強化離線視覺化設定、草稿安全遷移、手機問答和 PNG。第二批 R1 後已有受控的 draft-only Pages 非正式線上驗收（非正式發布），與正式報價流程分離。2026-12-29 [驗收版](https://xicloudpaycomtw.github.io/LaundryLaunch/) 的 [成功部署 run 52471491250](https://github.com/XiCloudPayComTw/LaundryLaunch/actions/runs/52471491250) 對應 main 522f1b1e38fb31d64da53719f4ccf6800948983e；第三批此 PR 未部署。實際驗收、限制見 [第一批 QA](docs/BATCH_001_QA.md)、[R1 回歸 QA](docs/BATCH_001_R1_QA.md)、[第二批 QA](docs/BATCH_002_QA.md) 及 [永久交接](docs/HANDOFF.md)。
