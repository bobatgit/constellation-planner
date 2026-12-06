import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * Copy the MapLibre worker into the public folder.
 *
 * MapLibre v6 loads its worker through `new URL('./maplibre-gl-worker.mjs', import.meta.url)`,
 * which a Vite bundle cannot resolve, so the browser 404s the worker and no
 * tile is ever drawn. Doing this in the config means dev, build and CI all get
 * the worker without depending on pnpm lifecycle scripts.
 * @returns a plugin that copies the two worker files before the build starts
 */
function maplibreWorker(): Plugin {
  const sourceDir = path.resolve(import.meta.dirname, 'node_modules/maplibre-gl/dist');
  const targetDir = path.resolve(import.meta.dirname, 'public/maplibre');
  return {
    name: 'cp-maplibre-worker',
    buildStart() {
      mkdirSync(targetDir, { recursive: true });
      for (const file of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
        const source = path.join(sourceDir, file);
        const target = path.join(targetDir, file);
        if (!existsSync(source)) {
          throw new Error(`MapLibre worker source missing at ${source}. Run pnpm install.`);
        }
        if (!existsSync(target) || !readFileSync(source).equals(readFileSync(target))) {
          copyFileSync(source, target);
          this.info(`copied ${file} to public/maplibre`);
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), maplibreWorker()],
  server: {
    port: 4173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
