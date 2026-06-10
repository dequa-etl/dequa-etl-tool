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
  }
})
