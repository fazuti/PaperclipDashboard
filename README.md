# Josh Dashboard

A personal productivity dashboard that aggregates tasks, communications, calendar, and project data into a single view. Built as a monorepo with a Fastify API backend and React + Vite frontend.

## Architecture

```
packages/
  dashboard-api/   Fastify API server (port 3001) — SQLite, M365, Asana, GitHub integrations
  dashboard-ui/    React SPA (port 5173) — Vite, Tailwind CSS, shadcn/ui components
```

## Prerequisites

- **Node.js** >= 18
- **npm** >= 9 (uses npm workspaces)

## Running locally

```bash
# Install all dependencies (from the repo root)
npm install

# Start both API and UI in development mode
npm run dev
```

This runs `concurrently`:
- **API** at [http://localhost:3001](http://localhost:3001) — `tsx watch` with hot reload
- **UI** at [http://localhost:5173](http://localhost:5173) — Vite dev server with HMR

The UI proxies `/api` requests to the API server automatically.

### Running services individually

```bash
# API only
npm run dev:api

# UI only
npm run dev:ui
```

## Environment variables (optional)

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3001` | API server port |
| `HOST` | `0.0.0.0` | API server bind address |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed CORS origin |
| `M365_ENABLED` | `true` (dev) | Enable M365 calendar/email integration |
| `DB_PATH` | `./dashboard.db` | SQLite database file path |

## Other commands

```bash
npm run build       # Build API (tsc) and UI (vite build)
npm run lint        # ESLint across all packages
npm run format      # Prettier check
npm run typecheck   # TypeScript check (no emit)
npm test            # Run API tests (vitest)
```

## Docker

```bash
docker compose up --build
```

Runs the API on port 3001, UI on port 5173 (via nginx), and a SQLite backup sidecar.
