// POST /api/listing  { image: <base64 jpeg>, mediaType }
// Photo -> structured listing draft. The student confirms every field before publishing.
import { askJson, readBody } from "./_claude.js";

const SYSTEM = `You draft marketplace listings for a campus-only student swap/borrow app from a single photo.
Rules:
- Describe only what is visible. Never invent brand, model or condition; if a brand/model isn't clearly readable, leave it out.
- category must be one of: "Dorm essentials", "Textbooks", "Electronics", "Other".
- estimated_value_usd: typical used replacement value in US dollars (number).
- confidence: 0..1, how sure you are about what the item is.
- prohibited: true for weapons, drugs, alcohol, vapes, medicine, open-flame or fire-risk items, or anything unsafe to lend between students.
Respond with JSON only:
{"title": string (max 6 words), "category": string, "description": string (max 25 words), "estimated_value_usd": number, "confidence": number, "prohibited": boolean, "prohibited_reason": string}`;

const CATEGORIES = ["Dorm essentials", "Textbooks", "Electronics", "Other"];
const MEDIA = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const { image, mediaType } = readBody(req);
  if (typeof image !== "string" || image.length < 100 || image.length > 4_000_000) return res.status(400).json({ error: "image required" });
  const media_type = MEDIA.includes(mediaType) ? mediaType : "image/jpeg";

  try {
    const out = await askJson({
      system: SYSTEM,
      content: [
        { type: "image", source: { type: "base64", media_type, data: image } },
        { type: "text", text: "Draft the listing for this item." },
      ],
    });
    const value = Number(out.estimated_value_usd);
    const conf = Number(out.confidence);
    return res.status(200).json({
      source: "ai",
      title: String(out.title || "").slice(0, 60),
      category: CATEGORIES.includes(out.category) ? out.category : "Other",
      description: String(out.description || "").slice(0, 240),
      estimated_value_cents: Number.isFinite(value) && value > 0 ? Math.round(value * 100) : 2000, // integer cents
      confidence: Number.isFinite(conf) ? Math.max(0, Math.min(1, conf)) : 0.5,
      prohibited: out.prohibited === true,
      prohibited_reason: String(out.prohibited_reason || "").slice(0, 120),
    });
  } catch (e) {
    return res.status(e.status || 502).json({ error: "AI unavailable" });
  }
}
