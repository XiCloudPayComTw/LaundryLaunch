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

export type FieldPath = readonly (string | number)[];
export interface FieldDifference { path: string; before: string; after: string }

export const formatPath = (path: FieldPath) => path.reduce<string>(
  (value, part) => typeof part === 'number' ? `${value}[${part}]` : value ? `${value}.${part}` : part, '',
);
const own = (value: unknown, key: string | number): unknown => value !== null && typeof value === 'object'
  && Object.hasOwn(value, key) ? (value as Record<string | number, unknown>)[key] : undefined;

export const at = (value: unknown, path: FieldPath): unknown => path.reduce<unknown>(own, value);

const replace = (root: unknown, [key, ...tail]: FieldPath, value: unknown): unknown => {
  if (key === undefined) return value;
  if (typeof key === 'string' && rejectKeys.has(key)) return root;
  if (root === null || typeof root !== 'object' || !Object.hasOwn(root, key)) return root;
  const next = replace(own(root, key), tail, value);
  if (Array.isArray(root) && typeof key === 'number') return root.map((item: unknown, index) => index === key ? next : item);
  return { ...root, [key]: next };
};

/** Visual edits never issue release attestations. Changes to source data revoke dependent flags. */
export const updateEditorField = (config: unknown, path: FieldPath, value: unknown): unknown => {
  const first = path[0];
  if (!path.length || first === 'schemaVersion' || first === 'release'
    || (first === 'status' && value !== 'draft' && value !== 'test')
    || at(config, ['status']) === 'production') return config;
  let next = replace(config, path, value);
  if (next === config) return config;
  next = replace(next, ['release'], { approved: false, calibrated: false });
  if ((first === 'brand' || first === 'contact') && path[1] !== 'approved') {
    next = replace(next, [first, 'approved'], false);
  }
  if (first === 'equipment' && typeof path[1] === 'number') {
    const id = path[1];
    if (path[2] === 'photo') next = replace(next, ['equipment', id, 'photoVerified'], false);
    if (['model', 'brand', 'kind', 'source', 'dimensions', 'washKg', 'dryKg', 'serviceClearanceMm', 'power',
      'water', 'drainage', 'exhaust', 'gas', 'gasTypes'].includes(String(path[2]))) {
      next = replace(next, ['equipment', id, 'verification'], 'pending');
    }
    if (['model', 'brand', 'kind'].includes(String(path[2]))) {
      next = replace(next, ['equipment', id, 'photoVerified'], false);
    }
  }
  return next;
};

export const toEditingDraft = (config: EstimateConfig): EstimateConfig => ({
  ...structuredClone(config),
  status: 'draft',
  configVersion: `${config.configVersion.slice(0, 51)}-draft`,
  release: { approved: false, calibrated: false },
});

export const formatUnvalidated = (value: unknown): string => JSON.stringify(value, null, 2) + '\n';

export const blankNumber = (value: string): number | null => {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : null;
};

const maxDiffItems = 160;
const display = (value: unknown): string => {
  if (value === undefined) return '—';
  if (value === null) return '待確認';
  if (typeof value === 'boolean') return value ? '是' : '否';
  const output = typeof value === 'string' ? value : JSON.stringify(value);
  return output.length > 200 ? output.slice(0, 197) + '…' : output;
};

export const compareEditor = (before: unknown, after: unknown): { items: FieldDifference[]; count: number } => {
  const items: FieldDifference[] = [];
  let count = 0;
  const walk = (left: unknown, right: unknown, path: FieldPath) => {
    if (Object.is(left, right)) return;
    if (left !== null && right !== null && typeof left === 'object' && typeof right === 'object'
        && Array.isArray(left) === Array.isArray(right)) {
      const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
      for (const key of keys) walk(own(left, key), own(right, key), [...path, Array.isArray(left) ? Number(key) : key]);
      return;
    }
    count += 1;
    if (items.length < maxDiffItems) items.push({ path: formatPath(path), before: display(left), after: display(right) });
  };
  walk(before, after, []);
  return { items, count };
};

export const workspaceKey = 'laundrylaunch.manager.workspace.v1';
export const parseWorkspace = (text: string | null): EditorCheck | null => text === null ? null : checkEditor(text);
