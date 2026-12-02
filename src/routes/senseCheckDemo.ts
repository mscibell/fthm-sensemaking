import { Router } from "express";
import { buildSynthesisPrompt } from "../lib/synthesis.js";
import { makeClient } from "../lib/gateway.js";
import type { Category, Entry } from "../types.js";

export const senseCheckDemoRouter = Router();

const CATEGORIES: Category[] = ["signal", "concept", "question", "watch"];
const MAX_ENTRIES = 200;

// Normalize a client-posted board item into the shape buildSynthesisPrompt wants.
// Demo mode has no database, so the board arrives in the request body; it is
// public board content (no secrets), but we still bound and sanitize it.
function normalize(raw: any): Entry | null {
  if (!raw || typeof raw !== "object") return null;
  const category = CATEGORIES.includes(raw.category) ? raw.category : "signal";
  const title = typeof raw.title === "string" ? raw.title.slice(0, 300) : "";
  const note = typeof raw.note === "string" ? raw.note.slice(0, 2000) : "";
  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((t: unknown): t is string => typeof t === "string").slice(0, 20)
    : [];
  if (!title && !note) return null;
  return {
    id: typeof raw.id === "string" ? raw.id : "",
    project: "",
    category,
    title,
    url: typeof raw.url === "string" ? raw.url : "",
    note,
    tags,
    addedBy: "",
    createdAt: 0,
  };
}

// POST /api/sense-check  { projectName?: string, entries: Entry[] }
// Stateless: builds the synthesis prompt from the posted board and makes a single
// chat.completions.create() call through the gateway. No DB, no auth. The gateway
// key stays server-side; only the (public) board content crosses from the client.
senseCheckDemoRouter.post("/sense-check", async (req, res, next) => {
  try {
    const projectName =
      typeof req.body?.projectName === "string" && req.body.projectName.trim()
        ? req.body.projectName.trim().slice(0, 200)
        : "this topic";

    const rawEntries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    const entries = rawEntries
      .slice(0, MAX_ENTRIES)
      .map(normalize)
      .filter((e: Entry | null): e is Entry => e !== null);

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
