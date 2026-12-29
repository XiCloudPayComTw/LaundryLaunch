import { assertLivePreviewSafe, assertPreviewDispatch, recheckReviewedMain } from './preview-guards.ts';

const reviewedSha = process.env.REVIEWED_SHA ?? '';
assertPreviewDispatch(
  process.env.GITHUB_EVENT_NAME, process.env.GITHUB_REF, process.env.PREVIEW_OPT_IN, reviewedSha, process.env.GITHUB_SHA,
);
recheckReviewedMain(process.cwd(), reviewedSha);
if (process.argv.includes('--live-site')) {
  await assertLivePreviewSafe(process.env.GITHUB_REPOSITORY ?? '', process.env.GH_TOKEN ?? '');
  // Re-read main after the live-site check, immediately before the official deployment action.
  recheckReviewedMain(process.cwd(), reviewedSha);
}
console.log('Preview 人工授權、main／歷史及正式設定安全檢查通過。');
