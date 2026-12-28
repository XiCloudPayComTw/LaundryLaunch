import { readProductionConfig } from './release-config.ts';

try {
  const config = readProductionConfig();
  console.log(`正式發布設定通過：${config.configVersion}。仍須通過測試與部署工作流程。`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'RELEASE_BLOCKED: 正式設定驗證失敗。');
  process.exitCode = 1;
}
