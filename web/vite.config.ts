/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
    // Tests run against the bundled fixture, whatever a developer has in .env.local.
    env: { VITE_CONTENT_SOURCE: 'fixture', VITE_CHECKOUT_URL: '', VITE_CMS_URL: '' },
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
  },
})
