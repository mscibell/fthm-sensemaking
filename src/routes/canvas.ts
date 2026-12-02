import { Router } from "express";
import { query } from "../db.js";
import { resolveUserId } from "../lib/user.js";
import type { Canvas, CanvasEdge, CanvasNode } from "../types.js";

export const canvasRouter = Router();

const EMPTY_CANVAS: Canvas = { nodes: [], edges: [], notes: {}, updatedAt: 0 };

function sanitizeNodes(raw: unknown): CanvasNode[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((n) => n && typeof n === "object")
    .map((n: any) => ({
      id: String(n.id),
      type: n.type === "note" ? "note" : "card",
      cardId: typeof n.cardId === "string" ? n.cardId : undefined,
      x: Number(n.x) || 0,
      y: Number(n.y) || 0,
    }));
}

function sanitizeEdges(raw: unknown): CanvasEdge[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e) => e && typeof e === "object")
    .map((e: any) => ({ id: String(e.id), from: String(e.from), to: String(e.to) }));
}

function sanitizeNotes(raw: unknown): Record<string, { text: string }> {
  const out: Record<string, { text: string }> = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, any>)) {
      out[k] = { text: typeof v?.text === "string" ? v.text : "" };
    }
  }
  return out;
}

// GET /api/projects/:slug/canvas -> current user's canvas for this fathom
canvasRouter.get("/projects/:slug/canvas", async (req, res, next) => {
  try {
    const userId = resolveUserId(req);
    const { rows } = await query(
      "SELECT nodes, edges, notes, updated_at FROM canvases WHERE user_id = $1 AND project_slug = $2",
      [userId, req.params.slug],
    );
    if (!rows.length) {
      res.json(EMPTY_CANVAS);
      return;
    }
    const r = rows[0];
    res.json({
      nodes: r.nodes ?? [],
      edges: r.edges ?? [],
      notes: r.notes ?? {},
      updatedAt: Number(r.updated_at),
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:slug/canvas -> save current user's canvas (upsert)
canvasRouter.put("/projects/:slug/canvas", async (req, res, next) => {
  try {
    const userId = resolveUserId(req);
    const slug = req.params.slug;

    const project = await query("SELECT slug FROM projects WHERE slug = $1", [slug]);
    if (!project.rowCount) {
      res.status(404).json({ error: "project_not_found" });
      return;
    }

    const body = req.body ?? {};
    const nodes = sanitizeNodes(body.nodes);
    const edges = sanitizeEdges(body.edges);
    const notes = sanitizeNotes(body.notes);
    const updatedAt = Date.now();

    await query(
      `INSERT INTO canvases (user_id, project_slug, nodes, edges, notes, updated_at)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6)
       ON CONFLICT (user_id, project_slug)
       DO UPDATE SET nodes = EXCLUDED.nodes, edges = EXCLUDED.edges,
                     notes = EXCLUDED.notes, updated_at = EXCLUDED.updated_at`,
      [
        userId,
        slug,
        JSON.stringify(nodes),
        JSON.stringify(edges),
        JSON.stringify(notes),
        updatedAt,
      ],
    );
    res.json({ nodes, edges, notes, updatedAt });
  } catch (err) {
    next(err);
  }
});
