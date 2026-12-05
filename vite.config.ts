import { defineConfig } from 'vite';

const previewHost = process.env.FREECODE_PREVIEW_HOST;

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: Number(process.env.PORT ?? 3000),
    allowedHosts: previewHost ? [previewHost] : [],
  },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
  },
});
