import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const scan = async (base) => {
  const files = [];
  for (const item of await readdir(base, { withFileTypes: true })) {
    const path = join(base, item.name);
    if (item.isDirectory()) files.push(...await scan(path));
    else { assert.ok(item.isFile(), '僅允許一般輸出檔案'); files.push(path); }
  }
  return files;
};

const publicDir = 'apps/public-estimator/dist';
const offlineDir = 'apps/offline-manager/dist';
const previewFiles = await scan(publicDir);
const previewHtml = await readFile(join(publicDir, 'index.html'), 'utf8');
assert.match(previewHtml, /src="\/LaundryLaunch\/assets\/[^"]+\.js"/, 'Pages 路徑應包含 /LaundryLaunch/');
assert.ok(previewFiles.some(path => path.endsWith('.js')), '公開版應包含 JS');
for (const file of previewFiles) {
  assert.doesNotMatch(file, /(?:offline-manager|\bfixtures\b|\.json$|\.map$)/i, '公開輸出含不應公開的檔案');
  if (/\.(?:js|html|css)$/.test(file)) {
    const text = await readFile(file, 'utf8');
    assert.doesNotMatch(text, /data-laundrylaunch-offline-editor|離線設定 JSON 編輯器|LAUNDRYLAUNCH_SYNTHETIC_TEST_ONLY|public-release\.json/,
      '公開 bundle 不得含離線管理、測試資料、設定路徑');
  }
}
const offlineFiles = await scan(offlineDir);
assert.deepEqual(offlineFiles, [join(offlineDir, 'index.html')], '離線管理維持單一 HTML');
const offlineHtml = await readFile(offlineFiles[0], 'utf8');
assert.match(offlineHtml, /離線設定 JSON 編輯器/, '確認檔案為離線管理版');
assert.doesNotMatch(offlineHtml, /<script\b[^>]*\bsrc\s*=/i, '離線 HTML 不載入外部 script 檔');
assert.doesNotMatch(offlineHtml, /<link\b[^>]*\bhref\s*=/i, '離線 HTML 不依賴外部 rel 資源');
console.log(`輸出隔離：公開預覽 ${previewFiles.length} 個檔案；離線管理 1 個獨立 HTML。靜態檢核通過。`);
