import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Use 5173 for dev to avoid conflicting with Docker (react-frontend maps host 3000→80)
    port: 5173,
    strictPort: true,
    host: true, // Listen on all interfaces so WSL can access it easily
    allowedHosts: true, // Allow tunnels (localhost.run, pinggy, etc.)
  },
  build: {
    rollupOptions: {
      output: {
        // Keep long-lived vendor code in separate chunks so app updates don't
        // re-download React/icons, and the initial page parses less JS.
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-icons': ['lucide-react'],
          'vendor-i18n': ['i18next', 'react-i18next'],
        },
      },
    },
  },
})
