import OpenAI from "openai";
import { requireAIConfig } from "../config.js";

// Builds an OpenAI-SDK client pointed at whatever OpenAI-compatible endpoint you
// configured (AI_BASE_URL). The SDK posts to {baseURL}/chat/completions with
// `Authorization: Bearer <AI_API_KEY>`, so AI_BASE_URL should include the path
// prefix the endpoint documents in its curl example (usually `/v1`). The model
// string must be one the endpoint exposes and the key is allowed to call.
//
// This is the single swap point for AI: change AI_BASE_URL / AI_API_KEY / AI_MODEL
// in the environment and nothing else here changes. See docs/AI-PROVIDER.md.
export function makeClient(): { client: OpenAI; model: string } {
  const cfg = requireAIConfig();
  const client = new OpenAI({
    baseURL: cfg.baseURL,
    apiKey: cfg.apiKey,
  });
  return { client, model: cfg.model };
}
