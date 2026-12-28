import { draftConfig } from '@laundrylaunch/estimate-core';
import { assertLocalPreviewSafe } from './preview-config.ts';

assertLocalPreviewSafe(draftConfig);
console.log('非正式 preview 只接受無價格／品牌素材／聯絡方式的 A 方案草稿，且沒有正式設定路徑。');
