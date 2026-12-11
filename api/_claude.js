// Shared Claude helper. The API key stays server-side (Vercel env var ANTHROPIC_API_KEY).
import Anthropic from "@anthropic-ai/sdk";

export const MODEL = "claude-opus-5-5";

let client;
export function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic();
  return client;
}

// Ask Claude for a JSON object and parse it defensively.
export async function askJson({ system, content, maxTokens = 2000 }) {
  const c = getClient();
  if (!c) throw Object.assign(new Error("AI not configured"), { status: 503 });
  const msg = await c.beta.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system,
    messages: [{ role: "user", content }],
  });
  if (msg.stop_reason === "refusal") throw Object.assign(new Error("refused"), { status: 422 });
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw Object.assign(new Error("no json"), { status: 502 });
  return JSON.parse(text.slice(start, end + 1));
}

export function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  try { return JSON.parse(req.body || "{}"); } catch { return {}; }
}
