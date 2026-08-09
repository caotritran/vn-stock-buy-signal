# VN Stock Buy Signal — Frontend

React + Vite + TypeScript frontend for the Vietnam stock/ETF "buy signal" alert app.

## Development

```bash
npm install
npm run dev
```

The dev server proxies `/api` to `http://localhost:8000` (see `vite.config.ts`). Make sure the
backend is running there, or update the proxy target for your setup (e.g. docker-compose).

## Build

```bash
npm run build
```

Type-checks with `tsc -b` and builds production assets into `dist/` via Vite.

## Docker

```bash
docker build -t vn-stock-buy-signal-frontend .
docker run -p 8080:80 vn-stock-buy-signal-frontend
```

The container serves the built SPA via nginx (`nginx.conf`). It does not proxy `/api` itself —
that's handled by a separate host-level nginx in front of both the frontend and backend
containers in production.

## Pages

- `/` — Watchlist: manage tracked symbols, view live layer/buy-signal status, trigger "Run Now".
- `/symbols/:symbol` — Symbol detail: price chart vs VNIndex, RSI subplot, config, past signals.
- `/signals` — Signal history: filterable table of past triggered signals.
