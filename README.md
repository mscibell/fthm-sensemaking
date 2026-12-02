# FTHM

A small, self-hosted **sense-making tool for teams**. Pick an ambiguous problem
(a "fathom"), collect four kinds of entries against it on a shared board, pull
cards onto your own private canvas to arrange and connect them, and ask an AI for
a "sense check" that names the pattern, the tension, and the open question.

It is deliberately small and hackable: a single Node service that serves a static
frontend and a handful of REST endpoints, Postgres for storage, and **any
OpenAI-compatible model endpoint** for the AI. No framework to learn, no build
step on the frontend. Clone it, point it at your data store and your AI, change
the content, ship it.

> This is a template. It ships with placeholder example content ("Onboarding
> redesign") so you can see it working in two minutes, then replace with your own.
> If you are adapting it with a coding agent (Claude Code, Cursor, etc.), start it
> on **[AGENTS.md](AGENTS.md)**.

## What you get

- **A shared board** with four columns: Signals, Core Concepts, Open Questions,
  Watchlist. Anyone with access adds entries (title, optional link, tags, note).
- **A private canvas** per person: drag board cards onto a grid, connect related
  ones, add free-standing sticky notes. Your layout is yours alone.
- **An AI sense check**: one button reads the whole board and writes a short
  synthesis. A single model call, server-side, through whatever AI you configure.

## Two ways to run it

| Mode | Storage | Auth | Good for |
| --- | --- | --- | --- |
| **Demo** (`FTHM_DEMO=1`) | None. One board baked into the frontend; each viewer's own edits live in their browser. | None. | A public, read-only showcase of one board with a live sense check. No database to run. |
| **Full** (default) | Postgres. Shared board, per-user private canvas, multiple fathoms. | A user id per request (placeholder header until you wire real auth). | A real tool your team uses together. |

The only thing both modes need is an AI endpoint for the sense check.

## Quickstart (demo mode, no database)

```bash
npm install
cp .env.example .env     # then set AI_BASE_URL / AI_API_KEY / AI_MODEL
FTHM_DEMO=1 npm run dev
```

Open http://localhost:3000. You get the example board and a working sense check.

## Quickstart (full app, with Postgres)

```bash
npm install
docker compose up -d     # local Postgres matching .env.example's DATABASE_URL
cp .env.example .env      # set DATABASE_URL and the AI_* vars
npm run migrate           # create tables + seed the example board
npm run dev
```

Open http://localhost:3000. The API is under `http://localhost:3000/api`.

To act as different people while testing the private canvas, the frontend sends an
`x-fthm-user` header you can set from the browser console:
`localStorage.setItem("fthm-dev-user", "alice")`. This is a dev stand-in for real
auth, see [docs/ADAPT.md](docs/ADAPT.md).

## Make it yours: the four swap points

Everything you will change lives behind four seams. Full walkthrough in
**[docs/ADAPT.md](docs/ADAPT.md)**.

1. **AI** - set `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` to any OpenAI-compatible
   endpoint (OpenAI, Anthropic, Azure, a local Ollama, a company gateway).
   [docs/AI-PROVIDER.md](docs/AI-PROVIDER.md)
2. **Data** - where the board and canvases live. Default Postgres; swap the
   connection string or the store. [docs/HOSTING.md](docs/HOSTING.md)
3. **Auth** - who the user is. One function, `src/lib/user.ts`, returns a stable
   user id. Replace it with your SSO/OIDC/proxy. [docs/ADAPT.md](docs/ADAPT.md)
4. **Content and branding** - the seeded board, the copy, the palette.
   [docs/ADAPT.md](docs/ADAPT.md)

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Liveness (+ DB readiness in full mode) |
| GET | `/api/projects` | List fathoms |
| POST | `/api/projects` | Create fathom `{ name }` (server slugifies) |
| GET | `/api/projects/:slug/entries` | Entries for a fathom |
| POST | `/api/projects/:slug/entries` | Add entry |
| DELETE | `/api/entries/:id` | Remove entry |
| GET | `/api/projects/:slug/canvas` | Current user's canvas |
| PUT | `/api/projects/:slug/canvas` | Save current user's canvas |
| POST | `/api/projects/:slug/sense-check` | Synthesis via your AI (full mode) |
| POST | `/api/sense-check` | Stateless synthesis from a posted board (demo mode) |

## Scripts

- `npm run dev` - run with hot reload
- `npm run build` - compile to `dist/`
- `npm run start` - run the compiled server
- `npm run migrate` - apply schema + seed (full mode)
- `npm run typecheck` - type-check without emitting
- `npm run lint` / `npm run format` - ESLint / Prettier

## Stack

Node 20+ and TypeScript, Express 5, Postgres via `pg`, the OpenAI SDK pointed at a
custom `baseURL` for the AI call. The frontend is plain static HTML/CSS/JS in
`public/`, no build step.

## Layout

```
src/            backend: config, db, routes, lib (AI client, auth seam, prompt)
public/         frontend: index.html, app.js, app.css, demo-data.js
db/             schema.sql + seed.sql
docs/           ADAPT, AI-PROVIDER, HOSTING guides
AGENTS.md       start here if a coding agent is helping you adapt it
```

## License

Add your own. This template ships without one; pick a license before publishing a
fork.

