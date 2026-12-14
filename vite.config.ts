import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5120',
        changeOrigin: true,
        // The speaking practice page opens a WebSocket through `/api/...`;
        // without this the dev proxy answers the upgrade with a plain HTTP
        // error and the page sits on "Đang kết nối" forever.
        ws: true,
      },
    },
  },
})
