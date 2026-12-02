import type { Request } from "express";

// Identity resolution. This placeholder trusts an `x-fthm-user` header so you can
// run and exercise the per-user canvas locally with no auth stack. It is NOT
// secure: anyone can send any header. Replace this one function with your real
// auth (SSO/OIDC session, JWT, reverse-proxy header, etc.); it just has to return
// a stable, trustworthy user id for the request. See docs/ADAPT.md ("Auth").
//
// The canvas is strictly private per user: never expose one user's canvas to
// another. Keep that invariant when wiring real auth.
export function resolveUserId(req: Request): string {
  const header = req.header("x-fthm-user");
  return (header && header.trim()) || "dev-user";
}
