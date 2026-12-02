import type { Category, Entry } from "../types.js";

const CATEGORY_LABELS: Record<Category, string> = {
  signal: "Signal",
  concept: "Core Concept",
  question: "Open Question",
  watch: "Watchlist",
};

function catLabel(key: string): string {
  return (CATEGORY_LABELS as Record<string, string>)[key] ?? key;
}

// Lifted unchanged from the prototype's buildSynthesisPrompt (fthm-prototype.html).
// Keep this server-side; do not ship prompt assembly to the browser.
export function buildSynthesisPrompt(entries: Entry[], projectName: string): string {
  const lines = entries
    .map((e) => {
      let line = "[" + catLabel(e.category) + "] " + (e.title || "Untitled");
      if (e.note) line += ": " + e.note;
      if (Array.isArray(e.tags) && e.tags.length) line += " (tags: " + e.tags.join(", ") + ")";
      return line;
    })
    .join("\n");

  return (
    'You are helping a team make sense of an early-stage, ambiguous topic called "' +
    projectName +
    '". ' +
    "Below is everything currently logged on their sense-making board: signals worth noticing, concepts the team is defining, open questions, and a watchlist.\n\n" +
    lines +
    "\n\nIn plain prose, with no bullet points and no headers, write a short synthesis in about 150 words: what pattern or throughline seems to be forming across these items, what is the most interesting tension between them, and what is the single most important open question that nothing here has answered yet. If there is not enough here yet to see a real pattern, say that plainly instead of forcing one."
  );
}
