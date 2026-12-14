import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnv, type Plugin } from 'vite'

// GitHub Pages has no rewrites. Top-level routes get their own copy of the app
// shell (served with a 200); 404.html is the shell for everything else, so deep
// links and refreshes still work. The whole site is noindex.
const TOP_LEVEL_ROUTES = ['signup', 'forgot', 'redirecting', 'callback', 'account', 'terms', 'privacy']

const pagesShell = (): Plugin => {
  let outDir = 'dist'
  return {
    name: 'pages-shell',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir)
    },
    closeBundle() {
      const index = readFileSync(resolve(outDir, 'index.html'), 'utf8')
      for (const r of TOP_LEVEL_ROUTES) writeFileSync(resolve(outDir, `${r}.html`), index)
      writeFileSync(resolve(outDir, '404.html'), index)
    },
  }
}

const REQUIRED_ENV = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']

export default defineConfig(({ command, mode }) => {
  // A build without the Supabase values would ship a site that can't sign in.
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    const missing = REQUIRED_ENV.filter((k) => !env[k])
    if (missing.length) throw new Error(`Missing ${missing.join(', ')}: set them in .env.local or as GitHub repo secrets.`)
  }
  return {
  base: '/',
  resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
  plugins: [react(), tailwindcss(), pagesShell()],
  test: { environment: 'jsdom', include: ['tests/**/*.test.{ts,tsx}'] },
  }
})
