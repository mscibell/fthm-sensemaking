import "dotenv/config";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? "postgres://fthm:fthm@localhost:5432/fthm",

  // Demo mode: no database, no auth. The board is baked into the frontend
  // (public/demo-data.js) and the sense-check reads the board from the request
  // body. Set FTHM_DEMO=1 to serve a self-contained, deployable demo (see
  // docs/HOSTING.md). Off by default, so the full DB-backed app is the norm.
  demo: process.env.FTHM_DEMO === "1" || process.env.FTHM_DEMO === "true",

  // Model access through any OpenAI-compatible chat-completions endpoint: a hosted
  // provider (OpenAI, Azure OpenAI, Together, Groq, ...), a local server (Ollama,
  // LM Studio, vLLM), or a company gateway (LiteLLM, Portkey, Cloudflare AI
  // Gateway). Only read when the sense-check endpoint actually needs it, so the
  // server can boot without a model configured. See docs/AI-PROVIDER.md.
  ai: {
    baseURL: process.env.AI_BASE_URL,
    apiKey: process.env.AI_API_KEY,
    model: process.env.AI_MODEL,
  },
};

// Validate the AI config only at the point of use.
export function requireAIConfig() {
  return {
    baseURL: required("AI_BASE_URL"),
    apiKey: required("AI_API_KEY"),
    model: required("AI_MODEL"),
  };
}
