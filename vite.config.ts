import { defineConfig } from 'vite'
const v = new Date().toISOString()
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 4000 },
  define: { __V__: JSON.stringify(v) },
  optimizeDeps: { exclude: ['@mtcute/wasm'] },
  plugins: [{ name: 'version', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ v }) }) } }],
})
