# AGENTS.md

Context for a coding agent (Claude Code, Cursor, etc.) helping someone adapt this
template for their own team. Read this first, then [docs/ADAPT.md](docs/ADAPT.md)
for the step-by-step. Human readers: [README.md](README.md) is the friendlier door.

## What FTHM is

A shared sense-making tool for early-stage, ambiguous problems. A team picks or
starts a "fathom" (a problem space) and collects four kinds of entries against it:
signals, core concepts, open questions, and a watchlist. On top of the shared
board, each person gets a private canvas to pull cards out, arrange them, connect
related ones, and add notes. An AI "sense check" reads the whole board and names
the pattern, the tension, and the most important open question.

It is intentionally small: one Node/Express service serving a static frontend plus
a REST API, Postgres for storage, and one model call to an OpenAI-compatible
endpoint. There is no frontend build step and no agent framework.

## Architecture

```
Browser (public/, static)            Backend (src/, one Node service)        AI endpoint
---------------------------          ------------------------------------    ------------------
board + canvas + sense-check  --->   Express REST API under /api             OpenAI-compatible
  app.js talks only to /api            routes/  CRUD + sense-check     --->    /chat/completions
  no secrets in the browser            lib/gateway.ts  the only AI call        (you configure it)
                                       lib/user.ts     resolves the user
                                       db.ts           Postgres pool
```

The frontend holds no secrets and talks only to this backend. The backend owns the
database, resolves the user, builds the prompt, and is the only thing that calls a
model. The AI key never reaches the browser.

Two modes, chosen by `FTHM_DEMO` (see `src/config.ts` and `src/index.ts`):
- **Full** (default): DB-backed. Mounts `projects`, `entries`, `canvas`, and
  `senseCheck` routes.
- **Demo** (`FTHM_DEMO=1`): no DB, no auth. The board is baked into
  `public/demo-data.js` and served from the browser's localStorage; only the
  stateless `senseCheckDemo` route reaches the server.

## File map

| File | Role |
| --- | --- |
| `src/config.ts` | All env parsing. `AI_*`, `DATABASE_URL`, `FTHM_DEMO`, `PORT`. |
| `src/index.ts` | Express app, mode switch, static serving, health check. |
| `src/db.ts` | Postgres pool + `query()` helper. |
| `src/lib/gateway.ts` | **The AI seam.** Builds the OpenAI client from `AI_*`. |
| `src/lib/user.ts` | **The auth seam.** Resolves a request to a user id. |
| `src/lib/synthesis.ts` | Builds the sense-check prompt from board entries. |
| `src/lib/slugify.ts` | Name to URL slug for new fathoms. |
| `src/routes/*.ts` | REST handlers. `senseCheck` (full) vs `senseCheckDemo`. |
| `src/types.ts` | `Project`, `Entry`, `Canvas`, `Category` shapes. |
| `db/schema.sql` | The three tables. |
| `db/seed.sql` | Starter board (full mode). |
| `public/app.js` | The whole frontend. Talks to `/api`, or to the demo store. |
| `public/demo-data.js` | Baked board + localStorage store (demo mode). |

## Data model

Three tables, matching `src/types.ts`:

- **project** (a fathom): `{ slug (id), name, createdAt }`.
- **entry** (a board card): `{ id, project (slug), category, title, url, note,
  tags[], addedBy, createdAt }` where `category` is one of
  `signal | concept | question | watch`.
- **canvas** (private, one per user per project):
  `{ nodes[], edges[], notes{}, updatedAt }`.
  - `node`: `{ id, type: "card" | "note", cardId?, x, y }`.
  - `edge`: `{ id, from (nodeId), to (nodeId) }`.
  - `notes`: `{ [nodeId]: { text } }`.
  - A canvas card node references a board entry by `cardId`. If that entry is later
    deleted from the board, the node must render as a muted "removed" placeholder,
    not silently vanish. Keep this behavior if you touch the canvas.

## The four swap points

What a fork changes, and nothing else needs to. Details in
[docs/ADAPT.md](docs/ADAPT.md).

1. **AI** - env only: `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`. Any
   OpenAI-compatible endpoint. The code in `src/lib/gateway.ts` does not change.
2. **Data** - `DATABASE_URL` for a different Postgres, or rewrite the small query
   layer (`src/db.ts` + the route handlers) to target another store.
3. **Auth** - replace the body of `resolveUserId` in `src/lib/user.ts` so it
   returns a stable, trustworthy user id from your real auth.
4. **Content and branding** - `db/seed.sql` and `public/demo-data.js` for the
   board; `public/index.html` for copy; `public/app.css` for the palette.

## Guardrails (do not break these)

- **The canvas is strictly private per user.** Never expose one user's canvas,
  notes, or layout to another user or to any shared/admin view. The query layer
  keys canvases by `(user_id, project_slug)`; keep that.
- **The AI key and prompt assembly stay server-side.** Never ship `AI_API_KEY`,
  the base URL, or `buildSynthesisPrompt` to the browser.
- **The placeholder `x-fthm-user` auth is not secure.** It trusts a client header.
  Do not ship it to production as-is; it exists only so the app runs with no auth
  stack. Swapping it is swap point 3.
- **No em dashes in UI copy or docs** (product-author preference; use commas,
  colons, or parentheses).
- The sense check is a single `chat.completions.create()` call, not an agent loop.
  Keep it that way unless you deliberately want tool use.

## Verify a change

```bash
npm run typecheck     # must pass
npm run lint
FTHM_DEMO=1 npm run dev   # fastest smoke test: no DB needed, sense check live
```

Then load http://localhost:3000, add a card, and click the sense-check button.

