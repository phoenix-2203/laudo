import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const pkg = (p: string) => fileURLToPath(new URL(`../../packages/${p}/src/index.ts`, import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@laudo/client': pkg('laudo-client'),
      '@laudo/tw-escrow-client': pkg('tw-escrow-client'),
    },
  },
  define: { global: 'globalThis' },
})
