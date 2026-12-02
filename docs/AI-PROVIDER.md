# AI provider

FTHM makes exactly one kind of AI call: a single chat completion for the sense
check. It uses the OpenAI SDK pointed at a custom base URL, so it works with **any
endpoint that speaks the OpenAI `/chat/completions` shape**. You configure it with
three environment variables and change no code.

```
AI_BASE_URL   the root the SDK posts to; it appends /chat/completions
AI_API_KEY    sent as  Authorization: Bearer <key>
AI_MODEL      a model name the endpoint exposes and the key may call
```

The one gotcha: **`AI_BASE_URL` must include whatever path prefix the endpoint's
own curl example shows**, usually `/v1`. The SDK does not add it for you here. If
the docs show `https://host/v1/chat/completions`, set `AI_BASE_URL=https://host/v1`.

## Presets

### OpenAI
```
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=sk-...
AI_MODEL=gpt-4o-mini
```

### Anthropic (OpenAI-compatible endpoint)
```
AI_BASE_URL=https://api.anthropic.com/v1
AI_API_KEY=sk-ant-...
AI_MODEL=claude-sonnet-4-5
```

### Azure OpenAI
Azure's path and auth differ slightly (deployment in the URL, `api-key` header).
The simplest route is to front it with a gateway (below) that normalizes it, or
set the base URL to your deployment root and the model to your deployment name.
Confirm the exact shape in your Azure resource's "Endpoints" page.

### Local model (Ollama)
No real key needed; any non-empty string satisfies the SDK.
```
AI_BASE_URL=http://localhost:11434/v1
AI_API_KEY=ollama
AI_MODEL=llama3.1
```
LM Studio and vLLM expose the same OpenAI-compatible surface; point `AI_BASE_URL`
at their local server and set `AI_MODEL` to a model they have loaded.

### Company / cloud gateway (LiteLLM, Portkey, Cloudflare AI Gateway)
These proxy many providers behind one OpenAI-compatible endpoint and a virtual key,
which is how you route through governance, logging, and cost controls.
```
AI_BASE_URL=https://your-gateway.example.com/v1
AI_API_KEY=<your virtual key>
AI_MODEL=<a model_name the gateway exposes; often provider-namespaced>
```
Gateways often namespace models by provider, e.g.
`bedrock/anthropic.claude-...` or `openai/gpt-4o`. Use the exact string the
gateway's model list shows, and make sure your key's allowlist includes it, or the
call returns 401/400.

## Why a gateway at all

The original build of this tool existed to route model calls through a company
LiteLLM gateway for credentialing and governance, rather than hitting a provider
directly. If your organization has that requirement, a gateway is the swap: set the
three `AI_*` vars to the gateway and nothing else changes. If you do not, point
straight at a provider or a local model.

## How it is wired (for the curious)

`src/lib/gateway.ts` builds the client; `src/config.ts` reads the env. The call
itself is in `src/routes/senseCheck.ts` (full mode) and
`src/routes/senseCheckDemo.ts` (demo mode): one `client.chat.completions.create()`
with the prompt from `src/lib/synthesis.ts`. If the `AI_*` vars are unset, the
endpoint returns a clean `503 model_gateway_unconfigured` and the rest of the app
still runs, so you can stand everything up before wiring the model.

## Troubleshooting

- **401 / 403**: wrong key, or the key is not allowed to call `AI_MODEL`.
- **404 on the request**: `AI_BASE_URL` is missing or has the wrong path prefix
  (the `/v1` gotcha), so the SDK posted to the wrong URL.
- **400 model not found**: `AI_MODEL` is not a name this endpoint exposes.
- **503 from FTHM**: the `AI_*` vars are not set in this process's environment.
