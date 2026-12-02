# Adapt FTHM for your team

This is the hands-on fork guide: take the template from "runs with example content"
to "our team's tool." If a coding agent is helping, point it at
[../AGENTS.md](../AGENTS.md) first, then work through the swap points below.

Everything you will change lives behind four seams. You can do them in any order,
but this order gets you to something real fastest.

## 0. Get it running first

Before changing anything, confirm the stock template works:

```bash
npm install
cp .env.example .env     # set AI_BASE_URL / AI_API_KEY / AI_MODEL
FTHM_DEMO=1 npm run dev
```

Open http://localhost:3000, add a card, click the sense-check button. If that
works, your AI is wired and the rest is content and configuration. If it returns
"model gateway unconfigured," your `AI_*` vars are not set. See
[AI-PROVIDER.md](AI-PROVIDER.md).

## 1. AI (swap point 1)

Env only, no code change. Set `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` to any
OpenAI-compatible endpoint: a provider, a local model, or a company gateway. Full
walkthrough and presets in [AI-PROVIDER.md](AI-PROVIDER.md).

If you want to change *what the AI says*, edit the prompt in
`src/lib/synthesis.ts` (`buildSynthesisPrompt`). It is one function that turns the
board into a single instruction. Keep it server-side. For example, you might ask
for different sections, a different length, or a different voice.

## 2. Content (swap point 4a)

The example board is "Onboarding redesign." Replace it with your own.

- **Full mode**: edit `db/seed.sql`. Change the project row and the entry rows, then
  re-run `npm run migrate` (it is idempotent). Or just run the app and add entries
  through the UI; the seed is only a starting point. In real use, your team fills
  the board through the app, so you may want to seed little or nothing.
- **Demo mode**: edit `public/demo-data.js`. Change `SLUG`, `PROJECT`, and the
  `BAKED` array, then redeploy. The four categories are `signal`, `concept`,
  `question`, `watch`. This is the canonical content for a demo deploy; viewers'
  own additions never touch it.

The data model for an entry: `{ category, title, url (optional), note, tags[] }`.
See [../AGENTS.md](../AGENTS.md) ("Data model") for the full shapes.

## 3. Branding and copy (swap point 4b)

- **Copy**: `public/index.html` holds the title, tagline, subhead, and the
  demo banner. Change the words to your team's framing. (Keep it em-dash-free if you
  are matching the original's style.)
- **Palette and type**: `public/app.css`. The original is a blues-and-grays,
  sans-serif system. Change the CSS custom properties at the top to re-skin it.
- **Name**: the product is called FTHM throughout. If you rename it, search
  `public/` and the docs; the internal `fthm` package name and `x-fthm-user` header
  are cosmetic and can stay.

## 4. Auth (swap point 3)

**This is the one you must do before anyone outside your team uses the full app.**

Out of the box, identity is a placeholder: `src/lib/user.ts` reads an `x-fthm-user`
request header and trusts it. Anyone can send any value, so it is fine for local
testing and unsafe for production.

Replace the body of `resolveUserId(req)` so it returns a **stable, trustworthy**
user id. Common patterns:

- **Identity-aware proxy** (Cloudflare Access, an OAuth2 proxy, corporate SSO in
  front of the app): the proxy validates the user and injects a header like
  `x-forwarded-email` or `cf-access-authenticated-user-email`. Read that header
  instead, and make sure the app is only reachable through the proxy so the header
  cannot be spoofed.
- **Session / JWT**: validate a cookie or bearer token in middleware and put the
  user id on the request; have `resolveUserId` read it.
- **OIDC/SSO directly in the app**: add a login route and session; `resolveUserId`
  returns the session's subject id.

Whatever you choose, the invariant is: every request resolves to one id, and the
**canvas is private to that id**. The storage layer already keys canvases by
`(user_id, project_slug)`; do not add any view that crosses users.

## 5. Data store (swap point 2)

The default is Postgres via `DATABASE_URL`. For most forks, pointing that at a
managed Postgres is all you need, see [HOSTING.md](HOSTING.md).

To use a different store (SQLite, a document DB, an existing internal API), the only
code that touches storage is `src/db.ts` (the pool and `query()` helper) and the
four route files in `src/routes/` that call `query()`. Reimplement those against
your store, keeping the same request/response shapes the frontend expects (the API
table in [../README.md](../README.md)). Nothing in `public/` needs to change.

## 6. Sharing and access model

In the original artifact, a board was shared by sharing a link. Self-hosted, you
decide who sees which fathom:

- Simplest: every authenticated user sees every fathom (what the template does).
- Per-fathom membership: add a membership table and filter `GET /api/projects` and
  the entry/canvas routes by it. This is a real feature to design, not a config
  flip; the canvas privacy invariant already gives you the per-user half.

## Verify

```bash
npm run typecheck
npm run lint
FTHM_DEMO=1 npm run dev     # smoke test with no DB
# and, for the full app:
docker compose up -d && npm run migrate && npm run dev
```

Then exercise it: create a fathom, add entries in each category, run a sense check,
drag cards onto the canvas and connect them, and (with real auth) confirm a second
user cannot see the first user's canvas.

## Working with a coding agent

This template is meant to be handed to an agent. A good opening prompt:

> Read AGENTS.md. This is the FTHM sense-making template. I want to adapt it for
> [your team / problem]. Our AI is [provider or gateway], our data store is
> [Postgres on X], and auth is [your SSO/proxy]. Walk me through the four swap
> points in docs/ADAPT.md, starting with getting it running in demo mode, and make
> the changes with me one seam at a time. Keep the guardrails in AGENTS.md.

Let it do one seam, verify, then the next. The guardrails section of AGENTS.md is
there so the agent does not quietly break canvas privacy or leak the AI key.

