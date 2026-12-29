import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { resolve } from 'node:path';

const RELEASE_FILE = 'config/public-release.json';
const SHA = /^[0-9a-f]{40}$/;
const EXPECTED_REPO = 'XiCloudPayComTw/LaundryLaunch';
const EXPECTED_SITE = 'https://xicloudpaycomtw.github.io/laundrylaunch/';

const blocked = (message: string): never => { throw new Error(`PREVIEW_BLOCKED: ${message}`); };

export const assertPreviewDispatch = (
  eventName: unknown, ref: unknown, optIn: unknown, reviewedSha: unknown, actualSha: unknown,
): void => {
  if (eventName !== 'workflow_dispatch' || ref !== 'refs/heads/main') blocked('只允許從 main 手動觸發。');
  if (optIn !== true && optIn !== 'true') blocked('必須明確同意公開非正式驗收版。');
  if (typeof reviewedSha !== 'string' || !SHA.test(reviewedSha) || reviewedSha !== actualSha) {
    blocked('輸入已審查的完整 main commit SHA，且須與觸發版本完全一致。');
  }
};

const statIfPresent = (name: string) => {
  try { return lstatSync(name); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    return blocked('正式設定路徑無法安全確認，已停止。');
  }
};

/** Even an invalid, empty, directory or broken-symlink release config is not an absence. */
export const assertPreviewConfigAbsent = (root: string): void => {
  const parent = statIfPresent(resolve(root, 'config'));
  if (parent && !parent.isDirectory()) blocked('config 不是一般目錄，不能確認正式設定不存在。');
  if (statIfPresent(resolve(root, RELEASE_FILE))) blocked('已存在正式設定路徑，禁止任何 preview 建置／部署。');
};

const git = (root: string, args: string[]): string => {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 }).trim();
  } catch {
    return blocked('無法完整確認 Git 歷史或遠端 main，已停止，不進行部署。');
  }
};

/** Fail closed if the release-config path ever entered the reviewed main commit's ancestry.
 * Preview cannot silently resume merely because a previously reviewed release config was removed. */
export const assertReviewHistory = (root: string, reviewedSha: string): void => {
  if (!SHA.test(reviewedSha)) blocked('main SHA 格式錯誤。');
  if (git(root, ['rev-parse', '--is-shallow-repository']) !== 'false') blocked('需完整 main Git 歷史。');
  if (git(root, ['rev-parse', 'HEAD']) !== reviewedSha) blocked('目前 checkout 與審查版本不符。');
  if (git(root, ['ls-tree', '--full-tree', reviewedSha, '--', RELEASE_FILE]) ||
      git(root, ['log', '--full-history', '--format=%H', '-n', '1', reviewedSha, '--', RELEASE_FILE])) {
    blocked('main 或其歷史曾含正式設定；不能用草稿 preview 覆蓋或取代正式發布。');
  }
  assertPreviewConfigAbsent(root);
};

export const recheckReviewedMain = (root: string, reviewedSha: string): void => {
  assertReviewHistory(root, reviewedSha);
  git(root, ['fetch', '--no-tags', '--no-recurse-submodules', 'origin', 'refs/heads/main']);
  if (git(root, ['rev-parse', 'FETCH_HEAD']) !== reviewedSha) blocked('遠端 main 已變動；請重新審查後再明確觸發。');
  assertReviewHistory(root, reviewedSha);
};

interface PagesSite {
  status?: string | null;
  cname?: string | null;
  build_type?: string;
  html_url?: string;
}

export const assertPagesSite = (site: PagesSite): string => {
  if (site.cname || site.build_type !== 'workflow' || typeof site.html_url !== 'string') {
    return blocked('Pages 必須由管理者先設定 GitHub Actions source、且無自訂網域；preview 不修改設定。');
  }
  let url: URL;
  try { url = new URL(site.html_url); } catch { return blocked('無法辨識 GitHub Pages 正確網址。'); }
  if (url.href.toLowerCase() !== EXPECTED_SITE || url.username || url.password || url.port || url.search || url.hash) {
    return blocked('不是預期的 LaundryLaunch Pages 網址；拒絕覆蓋未知網站。');
  }
  return url.href;
};

/** A 200 page must be an identifiable successful earlier preview. Missing/errored metadata is
 * never treated as an existing site being safe to replace. */
export const publishedPreviewSha = (status: number, body: string, pagesStatus: unknown): string | null => {
  if (status === 404 && (pagesStatus === null || pagesStatus === undefined)) return null;
  if (status !== 200) return blocked('現有 Pages 狀態不明；無法確認為未發布或已驗收的 preview。');
  const marker = body.match(/<meta\s+name="laundrylaunch-preview-revision"\s+content="([0-9a-f]{40})"\s*\/?\s*>/i);
  const noIndex = /<meta\s+name="robots"\s+content="noindex,\s*nofollow"\s*\/?\s*>/i.test(body);
  if (!marker || !noIndex) return blocked('目前網站無可辨識的 preview 標記；不覆蓋可能已正式運作的網站。');
  return marker[1];
};

export const assertPreviousPreviewRun = (runs: unknown, sha: string): void => {
  if (!Array.isArray(runs) || !runs.some(run => run && typeof run === 'object' &&
    run.head_sha === sha && run.head_branch === 'main' && run.event === 'workflow_dispatch' &&
    run.status === 'completed' && run.conclusion === 'success')) {
    blocked('現有網站的 preview SHA 沒有對應已成功的 main 手動 preview workflow；不覆蓋。');
  }
};

/** This remote read-only check belongs only to the authorized Pages workflow deployment job. */
export const assertLivePreviewSafe = async (repository: string, token: string): Promise<void> => {
  if (repository.toLowerCase() !== EXPECTED_REPO.toLowerCase() || !token) {
    blocked('指定的 GitHub repository 或讀取權杖不符。');
  }
  const api = async (path: string): Promise<Response> => {
    try {
      return await fetch(`https://api.github.com/repos/${EXPECTED_REPO}${path}`, {
        headers: {
          Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        redirect: 'error', signal: AbortSignal.timeout(15_000),
      });
    } catch {
      return blocked('GitHub Pages 檢查連線失敗；不部署。');
    }
  };
  const response = await api('/pages');
  if (!response.ok) blocked('不能讀取 Pages 設定，請管理者確認 Settings → Pages → Source 為 GitHub Actions；不自動啟用。');
  const site = await response.json() as PagesSite;
  const url = assertPagesSite(site);
  let published: Response;
  try {
    published = await fetch(url, {
      redirect: 'error', signal: AbortSignal.timeout(15_000),
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
  } catch {
    return blocked('無法確認現有 Pages 網站的公開狀態；不部署。');
  }
  // Only the canonical public site is read; no credential is sent to it.
  const safeSha = publishedPreviewSha(published.status, published.status === 200 ? await published.text() : '', site.status);
  if (safeSha === null) return;
  const runs = await api(`/actions/workflows/pages-preview.yml/runs?head_sha=${safeSha}&event=workflow_dispatch&status=success&per_page=10`);
  if (!runs.ok) blocked('無法確認上一個 preview 的 Actions 實際成功紀錄；不覆蓋。');
  const result = await runs.json() as { workflow_runs?: unknown };
  assertPreviousPreviewRun(result.workflow_runs, safeSha);
};
