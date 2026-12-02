import { Router } from "express";
import { query } from "../db.js";
import { slugify } from "../lib/slugify.js";
import type { Project } from "../types.js";

export const projectsRouter = Router();

function rowToProject(r: any): Project {
  return { slug: r.slug, name: r.name, createdAt: Number(r.created_at) };
}

// GET /api/projects -> list fathoms
projectsRouter.get("/projects", async (_req, res, next) => {
  try {
    const { rows } = await query(
      "SELECT slug, name, created_at FROM projects ORDER BY created_at ASC, name ASC",
    );
    res.json(rows.map(rowToProject));
  } catch (err) {
    next(err);
  }
});

// POST /api/projects { name } -> create fathom (server slugifies)
projectsRouter.post("/projects", async (req, res, next) => {
  try {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!name) {
      res.status(400).json({ error: "name_required" });
      return;
    }
    const slug = slugify(name);
    if (!slug) {
      res.status(400).json({ error: "name_not_sluggable" });
      return;
    }

    const existing = await query("SELECT slug FROM projects WHERE slug = $1", [slug]);
    if (existing.rowCount) {
      res.status(409).json({ error: "slug_exists", slug });
      return;
    }

    const createdAt = Date.now();
    await query("INSERT INTO projects (slug, name, created_at) VALUES ($1, $2, $3)", [
      slug,
      name,
      createdAt,
    ]);
    res.status(201).json({ slug, name, createdAt });
  } catch (err) {
    next(err);
  }
});
