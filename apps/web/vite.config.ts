import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwind()],
  build: { rollupOptions: { output: { manualChunks(id) {
    if (id.includes('/libphonenumber-js/')) return 'phone'
    if (id.includes('/@zip.js/')) return 'zip'
  } } } },
  server: { host: '127.0.0.1', port: 5173, strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:3000' } } },
})
