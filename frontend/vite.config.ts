import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Fixed dev port: fail loudly if 5173 is busy rather than silently
    // moving to 5174+ (a Cloudflare tunnel would then point at the wrong port).
    port: 5173,
    strictPort: true,
    // Bind on all interfaces so Windows-side cloudflared can reach the WSL
    // Vite server via localhost forwarding.
    host: true,
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      // Forward API calls to the FastAPI backend during development.
      '/health': { target: 'http://127.0.0.1:8000', changeOrigin: true },
      '/detect': { target: 'http://127.0.0.1:8000', changeOrigin: true },
      '/phone/sessions': { target: 'http://127.0.0.1:8000', changeOrigin: true },
      '/phone/ws': { target: 'http://127.0.0.1:8000', changeOrigin: true, ws: true },
    },
  },
})
