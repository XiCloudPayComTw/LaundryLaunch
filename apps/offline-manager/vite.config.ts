import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  publicDir: false,
  server: { host: '127.0.0.1' },
  build: { sourcemap: false, modulePreload: false },
});
