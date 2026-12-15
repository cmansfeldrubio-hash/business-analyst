import { defineConfig } from 'vite';

/** Backend del agente: un único ESM sin dependencias en tiempo de ejecución (`dist/backend.mjs`). */
export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'es2023',
    minify: false,
    lib: {
      entry: 'src/backend/index.ts',
      formats: ['es'],
      fileName: () => 'backend.mjs',
    },
  },
});
