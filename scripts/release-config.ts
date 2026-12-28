import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EstimateConfig } from '@laundrylaunch/estimate-core';
import { isProductionReady } from '@laundrylaunch/estimate-core/validation';

const root = fileURLToPath(new URL('../', import.meta.url));
const releasePath = resolve(root, 'config/public-release.json');
const assetDir = resolve(root, 'apps/public-estimator/public');

const checkedAsset = (value: string | null, label: string): { name: string; path: string } => {
  if (!value || !/^\/?assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:svg|webp|png|jpe?g|avif)$/i.test(value)) {
    throw new Error(`RELEASE_BLOCKED: ${label} 必須對應已核准的本地 assets/ 圖檔。`);
  }
  const name = value.replace(/^\//, '');
  const file = resolve(assetDir, name);
  try {
    if (!lstatSync(assetDir).isDirectory()) throw new Error('invalid asset directory');
    const dir = realpathSync(assetDir);
    const resolvedFile = realpathSync(file);
    const subpath = relative(dir, resolvedFile);
    const fileStat = lstatSync(file);
    if (!subpath || subpath === '..' || subpath.startsWith(`..${sep}`) || isAbsolute(subpath)
        || resolvedFile !== resolve(dir, name) || !fileStat.isFile() || fileStat.size === 0) {
      throw new Error('not a regular asset');
    }
    return { name, path: resolvedFile };
  } catch {
    throw new Error(`RELEASE_BLOCKED: ${label} 的本地圖檔未驗證或不存在。`);
  }
};

export const collectReleaseAssets = (config: EstimateConfig): Map<string, string> => {
  const entries = [checkedAsset(config.brand.logo, '品牌標誌')];
  for (const equipment of config.equipment) {
    if (equipment.enabled) entries.push(checkedAsset(equipment.photo, `設備 ${equipment.id}`));
  }
  return new Map(entries.map(({ name, path }) => [name, path]));
};

export const readProductionConfig = (): EstimateConfig => {
  let value: unknown;
  try {
    const stat = lstatSync(releasePath);
    if (!stat.isFile() || stat.size > 512 * 1024) throw new Error('invalid config file');
    value = JSON.parse(readFileSync(releasePath, 'utf8'));
  } catch {
    throw new Error('RELEASE_BLOCKED: 缺少有效的 config/public-release.json（正式設定須為不超過 512 KiB 的 JSON）。');
  }
  const validation = isProductionReady(value);
  if (!validation.ok) {
    throw new Error(`RELEASE_BLOCKED: 正式設定未通過驗證。\n${validation.errors.join('\n')}`);
  }
  const config = value as EstimateConfig;
  collectReleaseAssets(config);
  return config;
};
