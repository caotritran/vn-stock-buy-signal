import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Dev-only proxy so the Vite dev server forwards API calls to the
      // backend, matching what production nginx does with `/api`.
      //
      // - Local dev (backend running on host): http://localhost:8000
      // - docker-compose dev setup (frontend + backend containers on the
      //   same network): this could instead point at http://backend:8000
      //   (the backend service's container name) if running `vite dev`
      //   inside a container alongside the backend.
      // - Production does NOT use this proxy at all: the built static
      //   assets are served by nginx (see frontend/Dockerfile +
      //   frontend/nginx.conf), and a separate host-level nginx proxies
      //   `/api` to the backend container. This block only affects
      //   `npm run dev`.
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        // Backend routes have no /api prefix (e.g. /auth/login, /watchlist),
        // matching how production nginx strips it via `proxy_pass .../` —
        // strip it here too so `npm run dev` hits the same paths.
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
