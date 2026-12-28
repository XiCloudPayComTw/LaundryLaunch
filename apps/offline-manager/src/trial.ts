import { evaluateEstimate, recommendEquipment, validateConfig, type EstimateConfig, type EstimateInput, type EstimateResult } from '@laundrylaunch/estimate-core';

export interface TrialRun { result: EstimateResult | null; messages: string[] }
export const runEditorTrial = (config: EstimateConfig, input: EstimateInput): TrialRun => {
  if (config.status === 'production') return {
    result: null, messages: ['正式設定候選為唯讀。請複製成草稿或使用明確標記的測試設定。'],
  };
  const shape = validateConfig(config);
  if (!shape.ok) return { result: null, messages: shape.errors };
  const { equipment, ...site } = input;
  if (input.mode === 'manual') return { result: evaluateEstimate({ ...site, equipment }, config), messages: [] };
  const recommendation = recommendEquipment(site, config);
  if (!recommendation.equipment || recommendation.status !== 'test') {
    return { result: null, messages: recommendation.reasons.length
      ? recommendation.reasons : ['目前沒有已確認的可用推薦組合。'] };
  }
  const result = evaluateEstimate({ ...site, equipment: recommendation.equipment }, config);
  return { result, messages: recommendation.equipment.map(item =>
    `${config.equipment.find(model => model.id === item.id)?.model ?? item.id} × ${item.quantity}`) };
};
