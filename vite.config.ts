import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative paths, so the build works from any folder on a static host.
  base: './',
  plugins: [react()],
  // ExcelJS and jsPDF are big but only load when a file is opened or exported.
  build: { chunkSizeWarningLimit: 1200 },
  test: { environment: 'node' },
})
