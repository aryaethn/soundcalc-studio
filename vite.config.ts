import { copyFile } from 'node:fs/promises'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// The site is served from https://aryaethn.github.io/soundcalc-studio/, a
// subfolder, so every URL the app builds starts with this. Used everywhere
// (dev, tests, deploy) so what we test is exactly what we ship. In code,
// read it as import.meta.env.BASE_URL, never hard-code it.
const BASE = '/soundcalc-studio/'

/**
 * GitHub Pages has no rewrite rules: opening /soundcalc-studio/compare
 * directly would find no such file. Pages serves 404.html for any missing
 * path, so a copy of index.html there loads the app, and the router then
 * reads the URL. (The HTTP status is still 404.)
 */
function spaFallback(): Plugin {
  let outDir = 'dist'
  return {
    name: 'spa-fallback-404',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    async closeBundle() {
      await copyFile(path.join(outDir, 'index.html'), path.join(outDir, '404.html'))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: BASE,
  plugins: [react(), tailwindcss(), spaFallback()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              // React in its own file: it's needed everywhere and changes
              // rarely, so browsers keep it cached across our deploys.
              // Deliberately narrow: a catch-all "node_modules" group would
              // also capture libraries that are only loaded lazily (the
              // popover and dialog machinery) and load them up front again.
              name: 'react',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
          ],
        },
      },
    },
  },
  // Pyodide loads its own runtime files at run time; Vite's dependency
  // pre-bundling would break those internal paths.
  optimizeDeps: { exclude: ['pyodide'] },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
})
