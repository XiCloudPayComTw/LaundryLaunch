import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const publicDist = 'apps/public-estimator/dist';
const offlineDist = 'apps/offline-manager/dist';
const target = 'dist/preview-artifact';
const publicRoot = join(target, 'public-preview', 'LaundryLaunch');
const offlineRoot = join(target, 'offline-manager');

// Do not copy repository files, a release build, or user settings.
const files = await readdir(publicDist);
assert.deepEqual(files.sort(), ['assets', 'index.html']);
const assets = await readdir(join(publicDist, 'assets'), { withFileTypes: true });
assert.ok(assets.length && assets.every(item => item.isFile() && /^[A-Za-z0-9_.-]+\.(?:css|js)$/.test(item.name)));
const html = await readFile(join(publicDist, 'index.html'), 'utf8');
assert.match(html, /\/LaundryLaunch\/assets\//);
assert.deepEqual(await readdir(offlineDist), ['index.html']);
await mkdir('dist', { recursive: true });
try {
  await mkdir(target);
} catch (error) {
  if (error?.code !== 'EEXIST') throw error;
  console.error('已存在預覽輸出。請先移開 dist/preview-artifact，避免把舊版檔案混入新預覽。');
  process.exit(1);
}
await mkdir(publicRoot, { recursive: true });
await mkdir(offlineRoot, { recursive: true });
await cp(join(publicDist, 'index.html'), join(publicRoot, 'index.html'), { errorOnExist: true, force: false });
await cp(join(publicDist, 'assets'), join(publicRoot, 'assets'), { recursive: true, errorOnExist: true, force: false });
await cp(join(offlineDist, 'index.html'), join(offlineRoot, 'LaundryLaunch-Offline.html'), { errorOnExist: true, force: false });
await writeFile(join(target, 'README-預覽.md'), `# LaundryLaunch 第二批預覽

**非正式預覽，沒有正式價格、不公開部署。** 設備型號以 A 方案為原型，規格、價格、素材及施工可行性仍待核定。

## 公開版問答預覽（本機）
1. 解壓後，在本說明所在目錄開啟終端機。
2. Windows 執行 \`py -3 -m http.server 4173 --bind 127.0.0.1 --directory public-preview\`；macOS/Linux 使用 \`python3 -m http.server 4173 --bind 127.0.0.1 --directory public-preview\`。
3. 以瀏覽器開啟 http://127.0.0.1:4173/LaundryLaunch/ ，可走完整問答及下載非正式需求摘要 PNG。不要直接用 file:// 打開公開版，因為資產與路由使用 /LaundryLaunch/。
4. 測完在終端機按 Ctrl+C 關閉服務。只綁本機，不要將資料夾公開託管。

## 私用的獨立離線工作台
雙擊 offline-manager/LaundryLaunch-Offline.html，不需要本機伺服器、安裝套件或網路。JSON 匯入、驗證、備份及匯出都在本機。不同瀏覽器對 file:// 本機儲存支援不一，請使用下載備份；切勿填寫或分享內部進貨成本、金鑰或客戶資料。草稿／測試設定不等於正式發布授權。

兩個應用分開，不可將 offline-manager 檔案複製到公開網站。
`, { flag: 'wx' });
console.log('非正式預覽已打包：公開問答及獨立離線工具（未部署）。');
