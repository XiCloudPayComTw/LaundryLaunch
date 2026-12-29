import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { draftConfig } from '@laundrylaunch/estimate-core';
import { assertDraftPreview, assertLocalPreviewSafe } from '../scripts/preview-config.ts';
import {
  assertPagesSite, assertPreviewDispatch, assertPreviousPreviewRun, assertReviewHistory, publishedPreviewSha,
} from '../scripts/preview-guards.ts';
import { syntheticConfig } from './fixtures/synthetic.ts';

const sha = '0123456789abcdef'.repeat(2) + '01234567';
const sha2 = 'f'.repeat(40);
const isolated = (run: (path: string) => void) => {
  const root = mkdtempSync(join(tmpdir(), 'laundrylaunch-preview-guard-'));
  try { run(root); } finally { rmSync(root, { recursive: true, force: true }); }
};
const blocked = /PREVIEW_BLOCKED:/u;

describe('非正式 Pages preview 安全門檻（不連線、不部署）', () => {
  test('只有明確同意且已審查完整 SHA 的 main 手動事件可通過；PR/push/非 main/陳舊 SHA 拒絕', () => {
    assert.doesNotThrow(() => assertPreviewDispatch('workflow_dispatch', 'refs/heads/main', true, sha, sha));
    assert.doesNotThrow(() => assertPreviewDispatch('workflow_dispatch', 'refs/heads/main', 'true', sha, sha));
    for (const variant of [
      ['pull_request', 'refs/heads/main', true, sha, sha],
      ['push', 'refs/heads/main', true, sha, sha],
      ['workflow_dispatch', 'refs/heads/preview', true, sha, sha],
      ['workflow_dispatch', 'refs/tags/main', true, sha, sha],
      ['workflow_dispatch', 'refs/heads/main', false, sha, sha],
      ['workflow_dispatch', 'refs/heads/main', 'false', sha, sha],
      ['workflow_dispatch', 'refs/heads/main', undefined, sha, sha],
      ['workflow_dispatch', 'refs/heads/main', true, sha2, sha],
      ['workflow_dispatch', 'refs/heads/main', true, sha.slice(0,7), sha],
      ['workflow_dispatch', 'refs/heads/main', true, '', ''],
    ]) assert.throws(() => assertPreviewDispatch(...variant as [unknown,unknown,unknown,unknown,unknown]), blocked);
  });

  test('設定內容僅允許 A 全待確認 draft；測試／production／設備售價／任一報價／品牌或聯絡資訊拒絕', () => {
    assert.doesNotThrow(() => assertDraftPreview(draftConfig));
    const testOnly = syntheticConfig();
    assert.throws(() => assertDraftPreview(testOnly), blocked);
    assert.throws(() => assertDraftPreview({ ...testOnly, status: 'production' }), blocked);
    assert.throws(() => assertDraftPreview({ ...draftConfig, status: 'test' }), blocked);
    const variants = [
      (c: typeof draftConfig) => { c.equipment[0].price = { amount: 0, taxIncluded: true }; },
      (c: typeof draftConfig) => { c.equipment[0].washKg = 12; },
      (c: typeof draftConfig) => { c.pricing.taxRate = .05; },
      (c: typeof draftConfig) => { c.pricing.signage = { amount: 1, taxIncluded: true }; },
      (c: typeof draftConfig) => { c.fixtures[0].price = { amount: 1, taxIncluded: true }; },
      (c: typeof draftConfig) => { c.tanks[0].price = { amount: 1, taxIncluded: true }; },
      (c: typeof draftConfig) => { c.release.approved = true; },
      (c: typeof draftConfig) => { c.brand.name = '純合成禁止發布'; },
      (c: typeof draftConfig) => { c.contact.telephone = '00000000'; },
    ];
    for (const change of variants) {
      const candidate = structuredClone(draftConfig);
      change(candidate);
      assert.throws(() => assertDraftPreview(candidate), blocked);
    }
  });

  test('正式設定路徑不論空檔、測試設定、合成 production 候選、目錄或壞連結都阻止 preview', () => isolated(root => {
    assert.doesNotThrow(() => assertLocalPreviewSafe(draftConfig, root));
    mkdirSync(join(root, 'config'));
    const path = join(root, 'config/public-release.json');
    for (const raw of ['', JSON.stringify(syntheticConfig()), JSON.stringify({...syntheticConfig(),status:'production'})]) {
      writeFileSync(path, raw);
      assert.throws(() => assertLocalPreviewSafe(draftConfig, root), blocked);
      rmSync(path);
    }
    mkdirSync(path);
    assert.throws(() => assertLocalPreviewSafe(draftConfig, root), blocked);
    rmSync(path, { recursive: true });
    symlinkSync(join(root, 'missing-configuration'), path);
    assert.throws(() => assertLocalPreviewSafe(draftConfig, root), blocked);
  }));

  test('完整本機合成 Git 歷史：曾有正式設定的 main 即使刪除檔案，仍不能以 preview 覆蓋', () => isolated(root => {
    const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding:'utf8', stdio:['ignore','pipe','pipe'] }).trim();
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'fixture@example.invalid');
    git('config', 'user.name', 'Preview guard fixture');
    writeFileSync(join(root, 'README.md'), 'test fixture, not a release');
    git('add', 'README.md');
    git('commit', '-q', '-m', 'draft only');
    const safeHead = git('rev-parse','HEAD');
    assert.doesNotThrow(() => assertReviewHistory(root,safeHead));
    assert.throws(() => assertReviewHistory(root,sha2), blocked);
    mkdirSync(join(root,'config'));
    writeFileSync(join(root, 'config/public-release.json'), '{}');
    git('add', 'config/public-release.json');
    git('commit', '-q', '-m', 'synthetic historical release path');
    assert.throws(() => assertReviewHistory(root,git('rev-parse','HEAD')),blocked);
    git('rm','-q','config/public-release.json');
    git('commit','-q','-m','remove historical fixture');
    assert.throws(() => assertReviewHistory(root,git('rev-parse','HEAD')),blocked);
  }));

  test('已存在 Pages 網站需正確來源/網址及可辨識舊 preview、正式或不明頁面一律拒絕', () => {
    const url = 'https://xicloudpaycomtw.github.io/LaundryLaunch/';
    assert.equal(assertPagesSite({build_type:'workflow',html_url:url,cname:null}),url);
    for (const site of [
      {build_type:'legacy',html_url:url}, {build_type:'workflow',html_url:url,cname:'example.invalid'},
      {build_type:'workflow',html_url:'https://example.invalid/'},
      {build_type:'workflow',html_url:url+'?preview=yes'},
    ]) assert.throws(() => assertPagesSite(site),blocked);
    const marker = `<meta name="laundrylaunch-preview-revision" content="${sha}"><meta name="robots" content="noindex, nofollow">`;
    assert.equal(publishedPreviewSha(404,'',null),null);
    assert.equal(publishedPreviewSha(200,marker,'built'),sha);
    for (const [status, html, state] of [
      [404,'','built'],[403,'',null],[500,'',null],[200,'<h1>正式網站</h1>','built'],
      [200,marker.replace('noindex','index'),'built'],
      [200,marker.replace(sha,'bad'),'built'],
    ] as [number,string,unknown][]) assert.throws(() => publishedPreviewSha(status,html,state),blocked);
    const success = {head_sha:sha,head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'success'};
    assert.doesNotThrow(() => assertPreviousPreviewRun([success],sha));
    for (const runs of [[],[{...success,head_sha:sha2}],[{...success,head_branch:'feature'}],
      [{...success,event:'push'}],[{...success,status:'in_progress'}],[{...success,conclusion:'failure'}]]) {
      assert.throws(() => assertPreviousPreviewRun(runs,sha),blocked);
    }
  });
});
