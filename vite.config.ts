import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/**
 * Vite configuration for Semester Quest.
 * - Uses '/' during local development (`vite`) for clean root URLs.
 * - Uses '/semester-quest/' during production builds for GitHub Pages compatibility
 *   (overrideable via `VITE_BASE_PATH`).
 */
export default defineConfig(({ command }) => {
  const base =
    process.env.VITE_BASE_PATH ??
    (command === 'serve' ? '/' : '/semester-quest/')

  return {
    base,
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      strictPort: false,
      allowedHosts: ['.manus.computer'],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'three-core': ['three'],
            'r3f-ecosystem': ['@react-three/fiber', '@react-three/drei'],
          },
        },
      },
    },
  }
})
