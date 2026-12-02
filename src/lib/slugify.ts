// Server-side slug generation for new fathoms. Turns a display name into a URL-safe
// id, e.g. "Onboarding Research" -> "onboarding-research".
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
