import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { collectReleaseAssets, readProductionConfig } from '../../scripts/release-config.ts';

export default defineConfig(({ mode }) => {
  const config = mode === 'release' ? readProductionConfig() : null;
  const previewSha = !config ? process.env.LAUNDRYLAUNCH_PREVIEW_SHA : undefined;
  if (previewSha && !/^[0-9a-f]{40}$/.test(previewSha)) throw new Error('PREVIEW_BLOCKED: 非法 preview commit SHA。');
  const draftPreviewMetadata: Plugin = {
    name: 'laundrylaunch-draft-preview-metadata',
    transformIndexHtml() {
      if (config) return undefined;
      return [
        { tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' }, injectTo: 'head' },
        ...(previewSha
          ? [{ tag: 'meta', attrs: { name: 'laundrylaunch-preview-revision', content: previewSha }, injectTo: 'head' as const }]
          : []),
      ];
    },
  };
  const approvedAssets: Plugin = {
    name: 'laundrylaunch-approved-assets',
    generateBundle() {
      if (!config) return;
      for (const [fileName, path] of collectReleaseAssets(config)) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(path) });
      }
    },
  };
  return {
    base: '/LaundryLaunch/',
    plugins: [react(), draftPreviewMetadata, approvedAssets],
    publicDir: false,
    server: { host: '127.0.0.1' },
    preview: { host: '127.0.0.1' },
    define: {
      __LAUNDRYLAUNCH_RELEASE__: JSON.stringify(config),
    },
    build: {
      outDir: config ? 'dist-release' : 'dist',
      emptyOutDir: true,
      sourcemap: false,
      copyPublicDir: false,
    },
  };
});
