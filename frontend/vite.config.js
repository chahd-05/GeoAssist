import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
const testServerConfig =
  process.env.GV41_E2E === '1'
    ? {}
    : { devtools: { apply: 'serve' } }

export default defineConfig({
  ...testServerConfig,
  plugins: [react()],
})
