import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * UI del agente: `src/ui/index.html` → `dist/ui/`, con rutas relativas (la suite la sirve desde
 * `agent://<id>/`). React, los componentes de `@suite/ui-kit` y su tema se compilan dentro.
 */
export default defineConfig({
  root: 'src/ui',
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: '../../dist/ui',
    emptyOutDir: true,
    target: 'es2023',
  },
});
