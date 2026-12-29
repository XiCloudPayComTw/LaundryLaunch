import { draftConfig } from '@laundrylaunch/estimate-core';
import assert from 'node:assert/strict';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { assertLocalPreviewSafe } from './preview-config.ts';

assertLocalPreviewSafe(draftConfig);
const out = 'apps/public-estimator/dist';
assert.ok((await lstat(out)).isDirectory(), 'preview 輸出必須是一般目錄');
const top = await readdir(out, { withFileTypes: true });
assert.deepEqual(top.map(item => item.name).sort(), ['assets', 'index.html']);
assert.ok(top.some(item => item.name === 'assets' && item.isDirectory()));
assert.ok(top.some(item => item.name === 'index.html' && item.isFile()));
const assets = await readdir(join(out, 'assets'), { withFileTypes: true });
assert.ok(assets.some(item => item.name.endsWith('.js')) && assets.some(item => item.name.endsWith('.css')));
assert.ok(assets.every(item => item.isFile() && /^[A-Za-z0-9_.-]+\.(?:js|css)$/.test(item.name)),
  '只可含公版 JS/CSS 一般檔案，不可含離線工具、設定、照片、source maps 或測試產物');
const html = await readFile(join(out, 'index.html'), 'utf8');
assert.match(html, /<meta\s+name="robots"\s+content="noindex,\s*nofollow"\s*\/?\s*>/i);
assert.match(html, /src="\/LaundryLaunch\/assets\/[^"]+\.js"/);
const marker = process.env.LAUNDRYLAUNCH_PREVIEW_SHA;
if (marker) {
  assert.match(marker, /^[0-9a-f]{40}$/);
  assert.ok(html.includes(`name="laundrylaunch-preview-revision" content="${marker}"`), '部署候選 HTML 缺少精確 preview SHA 標記');
}
for (const source of [html, ...await Promise.all(assets.map(item => readFile(join(out, 'assets', item.name), 'utf8')))]) {
  assert.doesNotMatch(source,
    /data-laundrylaunch-offline-editor|離線設定 JSON 編輯器|LAUNDRYLAUNCH_SYNTHETIC_TEST_ONLY|public-release\.json/,
    'Preview 不得包含離線管理、合成測試 fixture 或正式設定路徑');
}
console.log(`Preview 公版 dist 允許清單/noindex/草稿設定：${assets.length + 1} 個一般檔案通過；不含離線工具。`);
