# Hosting and data

Where to run FTHM and where its data lives. Start by deciding which mode you want,
because it changes what you have to host.

## Which mode

- **Demo mode** (`FTHM_DEMO=1`): one Node service, no database. One board, baked
  into the frontend; each viewer's own edits stay in their browser. The only
  server call is the sense check. Deploy this as a public, read-only showcase with
  nothing to persist. This is the cheapest thing to run.
- **Full mode** (default): the same Node service plus a Postgres database. Shared
  board, per-user private canvas, multiple fathoms. This is the real team tool, and
  you must provision a database and (before production) real auth.

Both modes need the `AI_*` env set ([AI-PROVIDER.md](AI-PROVIDER.md)).

## Where the data lives

The full app stores everything in Postgres: three tables (`projects`, `entries`,
`canvases`, see `db/schema.sql`). `DATABASE_URL` is the only pointer. Options:

- **Local dev**: `docker compose up -d` starts a Postgres that matches the default
  `DATABASE_URL` in `.env.example`.
- **Managed Postgres**: Neon, Supabase, Render Postgres, Fly Postgres, RDS, Cloud
  SQL, etc. Create a database, copy its connection string into `DATABASE_URL`, run
  `npm run migrate` once to create the tables and seed the example board.
- **Your own Postgres**: any reachable instance; same steps.

The canvas tables hold per-user layout data keyed by `(user_id, project_slug)`.
Nothing here is large; a small instance is plenty. Back it up like any Postgres.

If you want a different store entirely (SQLite, a document DB, an existing API),
that is swap point 2: `src/db.ts` plus the route handlers are the only code that
touches storage. See [ADAPT.md](ADAPT.md).

## Build and run

```bash
npm install
npm run build        # compiles to dist/
npm start            # runs dist/index.js
```

Or use the included `Dockerfile` (single Node service, builds frontend-less):

```bash
docker build -t fthm .
docker run -p 3000:3000 --env-file .env fthm
```

The image copies `public/` and `db/`, so it can serve the app and run migrations in
either mode. Most hosts set `PORT`; the app honors it.

## Deploy targets

### Fly.io
```bash
fly launch --no-deploy          # generates fly.toml from the Dockerfile
fly secrets set AI_BASE_URL=... AI_API_KEY=... AI_MODEL=...
# full mode also:
fly secrets set DATABASE_URL=...        # e.g. `fly postgres create` then attach
# demo mode also:
fly secrets set FTHM_DEMO=1
fly deploy
```
An example `fly.toml` is included; rename `app` first.

### Render
New Web Service from the repo, Docker environment. Add the env vars (mark
`AI_API_KEY` and `DATABASE_URL` as secret). For full mode, add a Render Postgres and
use its internal connection string. Render sets `PORT`.

### A plain VPS / container host
Build the image or run `npm run build && npm start` behind a reverse proxy
(Caddy, nginx, a managed load balancer) that terminates TLS. Provide the same env.

### Behind a private network / SSO proxy
A common pattern: put the service behind an identity-aware proxy (Cloudflare
Access, an OAuth2 proxy, your corporate SSO) that injects a header identifying the
user, then read that header in `src/lib/user.ts`. See [ADAPT.md](ADAPT.md) ("Auth").

## Secrets

`AI_API_KEY` is the one true secret; `DATABASE_URL` usually contains a password.
Set both as host secrets, never commit them. `.env` is gitignored. Everything else
(`PORT`, `FTHM_DEMO`) is plain config.

## Cost shape

- Hosting: one small always-light Node service. Demo mode can scale to zero between
  visits on hosts that support it.
- Database (full mode only): one small Postgres instance.
- AI: one model call per sense-check click. Cost depends on your provider and
  model; the call caps output at 500 tokens.
