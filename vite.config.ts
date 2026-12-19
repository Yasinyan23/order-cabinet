import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// GitHub Pages serves the app from /<repo>/, the Docker image from /.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [vue()],
})
