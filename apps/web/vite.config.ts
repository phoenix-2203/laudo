import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const pkg = (p: string) => fileURLToPath(new URL(`../../packages/${p}/src/index.ts`, import.meta.url))

export default defineConfig({
  // GitHub Pages serves the app under /<repo>/; set BASE_PATH there.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  resolve: {
    alias: {
      '@laudo/client': pkg('laudo-client'),
      '@laudo/tw-escrow-client': pkg('tw-escrow-client'),
    },
  },
  define: { global: 'globalThis' },
})
