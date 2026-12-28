import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { collectReleaseAssets, readProductionConfig } from './release-config.ts';

const out = 'apps/public-estimator/dist-release';
const approvedAssets = collectReleaseAssets(readProductionConfig());
const entryAssets = new Set<string>();

const inspect = async (base: string): Promise<void> => {
  for (const entry of await readdir(base, { withFileTypes: true })) {
    const file = join(base, entry.name);
    if (entry.isDirectory()) {
      await inspect(file);
      continue;
    }
    assert.ok(entry.isFile(), '正式輸出只能使用普通檔案');
    const name = relative(out, file).split(sep).join('/');
    if (approvedAssets.has(name)) {
      assert.ok((await readFile(file)).equals(await readFile(approvedAssets.get(name)!)), `正式素材與核准檔不同：${name}`);
      approvedAssets.delete(name);
      continue;
    }
    assert.ok(name === 'index.html' || /^assets\/[a-zA-Z0-9_-]+\.(?:js|css)$/.test(name),
      `正式輸出包含不在允許清單中的檔案：${name}`);
    entryAssets.add(name);
    assert.doesNotMatch(await readFile(file, 'utf8'),
      /data-laundrylaunch-offline-editor|離線設定 JSON 編輯器|LAUNDRYLAUNCH_SYNTHETIC_TEST_ONLY|public-release\.json/,
      '正式輸出不得含離線管理、測試資料、設定路徑');
  }
};

await inspect(out);
assert.equal(approvedAssets.size, 0, '有核准素材未被輸出');
assert.ok(entryAssets.has('index.html') && [...entryAssets].some(asset => asset.endsWith('.js')), '缺少網站載入檔');
const html = await readFile(join(out, 'index.html'), 'utf8');
assert.match(html, /src="\/LaundryLaunch\/assets\/[^"]+\.js"/, 'Pages 專案 assets 路徑不正確');
console.log('正式網站輸出允許清單及授權素材逐檔比對通過。');
