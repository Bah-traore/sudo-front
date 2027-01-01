import react from '@vitejs/plugin-react'
import { defineConfig, type ProxyOptions } from 'vite'

const djangoOrigin = process.env.VITE_DJANGO_ORIGIN || 'http://localhost:9999'
const djangoProxy: ProxyOptions = {
  target: djangoOrigin,
  changeOrigin: true,
  secure: false,
  configure(proxy) {
    proxy.on('proxyReq', (proxyRequest, request) => {
      const incomingOrigin = request.headers.origin
      if (typeof incomingOrigin === 'string' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(incomingOrigin)) {
        proxyRequest.setHeader('origin', djangoOrigin)
      }
    })
  },
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/static/superadmin/' : '/',
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  server: {
    proxy: {
      '/api': djangoProxy,
      '/superadmin': djangoProxy,
      '/media': djangoProxy,
    },
  },
}))
