import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// Unique boot token generated each time `npm run dev` starts.
// Allows the app to reset local test mutations automatically on service restart.
const SERVER_BOOT_ID = `boot-${Date.now()}`

export default defineConfig({
  base: process.env.APP_BASE_PATH
    ? `${process.env.APP_BASE_PATH.replace(/\/+$/, '')}/`
    : '/',
  plugins: [react(), tailwindcss()],
  define: {
    __SERVER_BOOT_ID__: JSON.stringify(SERVER_BOOT_ID),
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: parseInt(process.env.PORT || '5173', 10),
  },
  preview: {
    host: '127.0.0.1',
    port: parseInt(process.env.PORT || '4173', 10),
  },
})
