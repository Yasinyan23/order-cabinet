import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// GitHub Pages serves the app from /<repo>/, the Docker image from /.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [vue()],
  // `VITE_API_BASE=/api npm run dev` + API on :3000 — фронт с живым бэкендом.
  server: { proxy: { '/api': 'http://localhost:3000' } },
  test: { include: ['src/**/*.test.ts'] },
})
