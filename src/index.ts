import fs from "node:fs";
import path from "node:path";
import express from "express";
import { config } from "./config.js";
import { senseCheckDemoRouter } from "./routes/senseCheckDemo.js";

const app = express();
app.use(express.json({ limit: "1mb" }));

// Tells the frontend which mode it is in, before the app boots. In demo mode the
// frontend serves the board from public/demo-data.js + localStorage and only the
// sense-check hits the server; in full mode it uses the REST API. Defined before
// the static handler so it is not shadowed by a file.
app.get("/config.js", (_req, res) => {
  res
    .type("application/javascript")
    .send(`window.FTHM_DEMO_ENABLED = ${config.demo ? "true" : "false"};\n`);
});

// Serve index.html ourselves with a per-deploy version stamp on its asset URLs,
// so a redeploy busts any browser/CDN cache of the CSS/JS (otherwise viewers see
// a stale board after content updates, since Cloudflare caches .js by extension).
// VERSION changes every process start, i.e. every deploy.
const VERSION = String(Date.now());
const INDEX_HTML = fs
  .readFileSync(path.resolve(process.cwd(), "public/index.html"), "utf8")
  .replace(/\/(app\.css|config\.js|demo-data\.js|app\.js)"/g, `/$1?v=${VERSION}"`);
app.get(["/", "/index.html"], (_req, res) => {
  res.set("Cache-Control", "no-store").type("html").send(INDEX_HTML);
});

// Serve the ported frontend (static single page) from public/. Same origin as
// the API, so the browser needs no CORS and there is no separate build step.
app.use(express.static(path.resolve(process.cwd(), "public")));

// Best-effort cleanup on shutdown; the full app closes the DB pool, demo mode
// has nothing to close.
let cleanup: () => Promise<void> = async () => {};

if (config.demo) {
  // Demo mode: no database, no auth. The board is baked into the frontend
  // (public/demo-data.js) and the sense-check reads the board from the request
  // body. Only the stateless sense-check endpoint is mounted.
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", mode: "demo" });
  });
  app.use("/api", senseCheckDemoRouter);
} else {
  // Full app: DB-backed board, canvas, and projects. Imported lazily so demo
  // mode never loads the pg pool or the DB-backed routes.
  const { pool } = await import("./db.js");
  const { projectsRouter } = await import("./routes/projects.js");
  const { entriesRouter } = await import("./routes/entries.js");
  const { canvasRouter } = await import("./routes/canvas.js");
  const { senseCheckRouter } = await import("./routes/senseCheck.js");
  cleanup = async () => {
    await pool.end();
  };

  // Health check. Does not touch the DB so it can report liveness even if the
  // database is down; a separate query reports DB readiness.
  app.get("/api/health", async (_req, res) => {
    let db = "down";
    try {
      await pool.query("SELECT 1");
      db = "up";
    } catch {
      db = "down";
    }
    res.json({ status: "ok", db });
  });

  app.use("/api", projectsRouter);
  app.use("/api", entriesRouter);
  app.use("/api", canvasRouter);
  app.use("/api", senseCheckRouter);
}

// Fallback error handler so routes can throw and get a clean 500.
app.use(
  (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(500).json({ error: "internal_error" });
  },
);

const server = app.listen(config.port, () => {
  console.log(`FTHM backend listening on http://localhost:${config.port}`);
});

function shutdown() {
  server.close(() => cleanup().finally(() => process.exit(0)));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
