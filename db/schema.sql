-- FTHM schema. The whole data model is these three tables: projects (fathoms),
-- entries (board cards), and canvases (one private layout per user per project).
-- See AGENTS.md ("Data model") for the field-by-field explanation.

-- A fathom / problem space.
CREATE TABLE IF NOT EXISTS projects (
  slug        TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  created_at  BIGINT NOT NULL
);

-- A board card. category is one of: signal | concept | question | watch.
CREATE TABLE IF NOT EXISTS entries (
  id          TEXT PRIMARY KEY,
  project     TEXT NOT NULL REFERENCES projects(slug) ON DELETE CASCADE,
  category    TEXT NOT NULL CHECK (category IN ('signal', 'concept', 'question', 'watch')),
  title       TEXT NOT NULL,
  url         TEXT NOT NULL DEFAULT '',
  note        TEXT NOT NULL DEFAULT '',
  tags        JSONB NOT NULL DEFAULT '[]'::jsonb,
  added_by    TEXT NOT NULL DEFAULT '',
  created_at  BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS entries_project_idx ON entries (project);

-- A private canvas, one per (user, project). nodes/edges/notes stored as JSONB
-- exactly as shaped in the prototype.
CREATE TABLE IF NOT EXISTS canvases (
  user_id       TEXT NOT NULL,
  project_slug  TEXT NOT NULL REFERENCES projects(slug) ON DELETE CASCADE,
  nodes         JSONB NOT NULL DEFAULT '[]'::jsonb,
  edges         JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes         JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at    BIGINT NOT NULL,
  PRIMARY KEY (user_id, project_slug)
);
