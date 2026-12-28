import type { EstimateConfig } from '@laundrylaunch/estimate-core';
import { draftConfig } from '@laundrylaunch/estimate-core/draft';
import { validateConfig } from '@laundrylaunch/estimate-core/validation';

export const maxBytes = 512 * 1024;
const rejectKeys = new Set(['__proto__', 'prototype', 'constructor']);
const statusText = { draft: '草稿', test: '僅限測試', production: '正式設定候選' } as const;

export type EditorCheck =
  | { ok: true; config: EstimateConfig; description: string }
  | { ok: false; errors: string[] };

export const stringify = (value: EstimateConfig): string => JSON.stringify(value, null, 2) + '\n';

export const initialText = (): string => stringify(draftConfig);

export const checkEditor = (text: string): EditorCheck => {
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    return { ok: false, errors: ['檔案不得超過 512 KiB。'] };
  }
  let value: unknown;
  try {
    value = JSON.parse(text, (key, item: unknown): unknown => {
      if (rejectKeys.has(key)) throw new Error('forbidden property');
      return item;
    });
  } catch {
    return { ok: false, errors: ['格式不是有效的設定 JSON，或包含不允許的欄位。'] };
  }
  const validation = validateConfig(value);
  if (!validation.ok) return { ok: false, errors: validation.errors };
  const config = value as EstimateConfig;
  return { ok: true, config, description: statusText[config.status] };
};
