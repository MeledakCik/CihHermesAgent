import {legacyPalette} from './src/theme.ts'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import metadata from './package.json' with {type:'json'}
import { cloudApiBase } from './src/cloud/api-base.ts'

// https://vite.dev/config/
export default defineConfig(({mode,command}) => {
  const env = loadEnv(mode,process.cwd(),'VITE_')
  const api = cloudApiBase(env.VITE_CIKHARMES_API_URL,command === 'serve')
  return {
  base: './',
  // Everything loads from disk, so one large file costs no download time.
  build: { chunkSizeWarningLimit: 900 },
  worker: { format: 'es' },
  define:{ __APP_VERSION__:JSON.stringify(metadata.version) },
  plugins: [react(),{name:'desktop-theme',enforce:'pre',transform:legacyPalette}, {name:'cloud-api-origin', transformIndexHtml(html) {
    const own = html.replace('https://*.vercel.app', api.startsWith('https://') ? new URL(api).origin : '')
    // The built app talks to these addresses only while it is being developed.
    return command === 'build' ? own.replace(/ (?:http|ws):\/\/(?:127\.0\.0\.1|localhost):\d+/g, '') : own
  }}],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
    watch: {
      ignored: ['**/.vs/**', '**/node_modules/**', '**/dist/**'],
    },
  },
  }
})
