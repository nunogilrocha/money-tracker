import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Write sw.js with the exact files of this build, so each new version replaces the old one. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = [...Object.keys(bundle).filter((f) => f.startsWith('assets/')), 'public/icon-192.png', 'public/icon-512.png']
        .map((f) => `/${f}`)
        .sort()
      const template = readFileSync(new URL('sw.template.js', import.meta.url), 'utf8')
      const page = readFileSync(new URL('index.html', import.meta.url), 'utf8')
      const version = createHash('sha256').update(files.join() + template + page).digest('hex').slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)),
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  // Saved data from another build may have another shape, so it is not reused.
  define: { __BUILD__: JSON.stringify(Date.now().toString(36)) },
  server: { proxy: { '/api': 'http://127.0.0.1:5001' } },
})
