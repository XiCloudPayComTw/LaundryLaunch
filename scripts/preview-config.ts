import { validateConfig, type EstimateConfig } from '@laundrylaunch/estimate-core';
import { INITIAL_EQUIPMENT_CATALOG } from '@laundrylaunch/estimate-core/draft';
import { fileURLToPath } from 'node:url';
import { assertPreviewConfigAbsent } from './preview-guards.ts';

export const assertDraftPreview = (value: unknown): void => {
  const validation = validateConfig(value);
  if (!validation.ok) throw new Error('PREVIEW_BLOCKED: 草稿 schema 無效，禁止預覽。');
  const draft = value as EstimateConfig;
  if (draft.status !== 'draft' || draft.release.approved || draft.release.calibrated || draft.brand.approved ||
      draft.brand.name !== null || draft.brand.logo !== null || draft.contact.approved ||
      draft.contact.lineUrl !== null || draft.contact.telephone !== null) {
    throw new Error('PREVIEW_BLOCKED: 預覽必須是無品牌素材／聯絡方式的未核准草稿。');
  }
  if (draft.equipment.length !== INITIAL_EQUIPMENT_CATALOG.length ||
      !INITIAL_EQUIPMENT_CATALOG.every((catalog, index) => {
        const model = draft.equipment[index];
        return model && model.id === catalog.id && model.model === catalog.model &&
          model.brand === catalog.brand && model.kind === catalog.kind &&
          model.enabled && model.verification === 'pending' &&
          model.source === null && model.dimensions === null && model.washKg === null &&
          model.dryKg === null && model.serviceClearanceMm === null && model.power === null &&
          model.water === null && model.drainage === null && model.exhaust === null &&
          model.gas === null && model.gasTypes === null && model.price === null &&
          model.photo === null && !model.photoVerified;
      })) {
    throw new Error('PREVIEW_BLOCKED: 預覽只能包含 A 方案八款、規格／價格／照片尚待確認的名錄。');
  }
  if (draft.pricing.transport !== null || draft.pricing.signage !== null || draft.pricing.taxRate !== null ||
      Object.values(draft.pricing.utilities).some(item => item !== null) ||
      Object.values(draft.decoration).some(item => item !== null) ||
      draft.region.some(item => item.multiplier !== null) ||
      draft.fixtures.some(item => item.price !== null) || draft.tanks.some(item => item.price !== null)) {
    throw new Error('PREVIEW_BLOCKED: 禁止任何已填報價欄位或區域係數進入 preview。');
  }
};

export const previewRepositoryRoot = fileURLToPath(new URL('../', import.meta.url));
export const assertLocalPreviewSafe = (draft: unknown, root = previewRepositoryRoot): void => {
  assertPreviewConfigAbsent(root);
  assertDraftPreview(draft);
};
