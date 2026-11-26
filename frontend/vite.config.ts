import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The FastAPI backend. Override with API_TARGET=http://host:port npm run dev
const apiTarget = process.env.API_TARGET ?? 'http://127.0.0.1:8000'

// The browser calls /api/...; Vite forwards it to FastAPI with the /api
// prefix stripped. Same origin for the browser, so no CORS setup is needed.
const proxy = {
  '/api': {
    target: apiTarget,
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy },
  preview: { proxy },
})
