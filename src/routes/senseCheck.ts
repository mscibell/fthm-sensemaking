import { Router } from "express";
import { query } from "../db.js";
import { buildSynthesisPrompt } from "../lib/synthesis.js";
import { makeClient } from "../lib/gateway.js";
import type { Entry } from "../types.js";

export const senseCheckRouter = Router();

function rowToEntry(r: any): Entry {
  return {
    id: r.id,
    project: r.project,
    category: r.category,
    title: r.title,
    url: r.url,
    note: r.note,
    tags: Array.isArray(r.tags) ? r.tags : [],
    addedBy: r.added_by,
    createdAt: Number(r.created_at),
  };
}

// POST /api/projects/:slug/sense-check
// Loads the fathom's entries server-side, builds the synthesis prompt, and makes
// a single chat.completions.create() call through the configured OpenAI-compatible
// endpoint (see src/lib/gateway.ts). Not an agentic loop.
senseCheckRouter.post("/projects/:slug/sense-check", async (req, res, next) => {
  try {
    const slug = req.params.slug;
    const project = await query("SELECT slug, name FROM projects WHERE slug = $1", [slug]);
    if (!project.rowCount) {
      res.status(404).json({ error: "project_not_found" });
      return;
    }
    const projectName = project.rows[0].name ?? "this topic";

    const { rows } = await query(
      "SELECT * FROM entries WHERE project = $1 ORDER BY created_at ASC",
      [slug],
    );
    const entries = rows.map(rowToEntry);
    if (!entries.length) {
      res.status(200).json({
        text: "Nothing on this board yet to read a pattern from. Add a few signals or concepts first.",
      });
      return;
    }

    const prompt = buildSynthesisPrompt(entries, projectName);

    let client;
    let model: string;
    try {
      ({ client, model } = makeClient());
    } catch (cfgErr) {
      // Gateway not configured yet. Return a clear 503 rather than a 500 so the
      // UI can show a friendly message during phases before the gateway is wired.
      res.status(503).json({
        error: "model_gateway_unconfigured",
        detail: (cfgErr as Error).message,
      });
      return;
    }

    try {
      const completion = await client.chat.completions.create({
        model,
        max_tokens: 500,
        messages: [{ role: "user", content: prompt }],
      });
      const text = (completion.choices[0]?.message?.content ?? "").trim();
      res.json({ text });
    } catch (modelErr: any) {
      // Pass the gateway's status through when it's a normal HTTP error (401/400
      // auth or model-allowlist problems, 429 rate limits are the ones operators
      // need to see), otherwise treat it as a 502 bad-gateway.
      const upstream = typeof modelErr?.status === "number" ? modelErr.status : undefined;
      const status = upstream && upstream >= 400 && upstream < 600 ? upstream : 502;
      res.status(status).json({
        error: "model_call_failed",
        status: upstream ?? null,
        detail: modelErr?.message ?? "Could not generate a synthesis just now.",
      });
    }
  } catch (err) {
    next(err);
  }
});
