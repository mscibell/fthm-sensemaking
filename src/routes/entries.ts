import { Router } from "express";
import { query } from "../db.js";
import { CATEGORIES, type Category, type Entry } from "../types.js";

export const entriesRouter = Router();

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

function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t): t is string => typeof t === "string")
    .map((t) => t.trim())
    .filter(Boolean);
}

// GET /api/projects/:slug/entries -> entries for a fathom
entriesRouter.get("/projects/:slug/entries", async (req, res, next) => {
  try {
    const { rows } = await query(
      "SELECT * FROM entries WHERE project = $1 ORDER BY created_at ASC",
      [req.params.slug],
    );
    res.json(rows.map(rowToEntry));
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:slug/entries -> add entry
entriesRouter.post("/projects/:slug/entries", async (req, res, next) => {
  try {
    const slug = req.params.slug;
    const project = await query("SELECT slug FROM projects WHERE slug = $1", [slug]);
    if (!project.rowCount) {
      res.status(404).json({ error: "project_not_found" });
      return;
    }

    const body = req.body ?? {};
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) {
      res.status(400).json({ error: "title_required" });
      return;
    }

    const category = body.category as Category;
    if (!CATEGORIES.includes(category)) {
      res.status(400).json({ error: "invalid_category", allowed: CATEGORIES });
      return;
    }

    const id = "e_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const entry: Entry = {
      id,
      project: slug,
      category,
      title,
      url: typeof body.url === "string" ? body.url.trim() : "",
      note: typeof body.note === "string" ? body.note.trim() : "",
      tags: normalizeTags(body.tags),
      addedBy: typeof body.addedBy === "string" ? body.addedBy.trim() : "",
      createdAt: Date.now(),
    };

    await query(
      `INSERT INTO entries (id, project, category, title, url, note, tags, added_by, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)`,
      [
        entry.id,
        entry.project,
        entry.category,
        entry.title,
        entry.url,
        entry.note,
        JSON.stringify(entry.tags),
        entry.addedBy,
        entry.createdAt,
      ],
    );
    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/entries/:id -> remove entry
entriesRouter.delete("/entries/:id", async (req, res, next) => {
  try {
    const { rowCount } = await query("DELETE FROM entries WHERE id = $1", [req.params.id]);
    if (!rowCount) {
      res.status(404).json({ error: "entry_not_found" });
      return;
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
