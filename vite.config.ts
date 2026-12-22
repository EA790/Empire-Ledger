import { defineConfig } from 'vite';

const previewHost = process.env.FREECODE_PREVIEW_HOST;

export default defineConfig({
  base: './',
  // The engine shell is TSX outside `src`, so opt into the automatic runtime.
  esbuild: { jsx: 'automatic' },
  server: {
    host: '0.0.0.0',
    port: Number(process.env.PORT ?? 3000),
    allowedHosts: previewHost ? [previewHost] : [],
    watch: {
      // Cargo's target dir holds tens of thousands of files; watching it
      // exhausts the OS inotify limit and takes the dev server down.
      // Chokidar 4 no longer expands globs, so match on the path itself.
      ignored: (path: string) => path.includes('/target/') || path.includes('/node_modules/'),
    },
  },
  // Only `tests/` holds suites. Without this, Vitest also collects the fixture
  // scripts under `.agents/skills`, which are samples rather than runnable
  // suites, and the run reports failures that have nothing to do with the app.
  test: {
    include: ['tests/**/*.test.ts'],
  },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    rollupOptions: {
      input: { main: 'index.html', engine: 'engine.html', ui: 'ui.html', studio: 'studio.html' },
    },
  },
});
