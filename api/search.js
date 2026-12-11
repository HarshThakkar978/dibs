// POST /api/search  { query, items: [{id,title,category,description,mode,tags}] }
// The client sends ONLY items that already passed campus-cluster / availability / value-cap filters.
// Claude ranks relevance; we drop any id that wasn't in the input, so inventory can never be invented.
import { askJson, readBody } from "./_claude.js";

const SYSTEM = `You match a college student's plain-language need to items other verified students on their campus have listed.
Think about what would actually solve the need, including alternatives (e.g. "wrinkled shirt" -> iron or garment steamer).
Only use items from the provided inventory. Never invent items. If nothing fits, return an empty list.
Respond with JSON only: {"interpretation": "<one short sentence: what they need>", "matches": [{"id": "<item id>", "reason": "<max 12 words, why it fits>"}]}
Order matches best first, max 5.`;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const { query, items } = readBody(req);
  if (typeof query !== "string" || !query.trim() || !Array.isArray(items)) return res.status(400).json({ error: "query and items required" });

  const inventory = items.slice(0, 80).map((i) => ({
    id: String(i.id).slice(0, 20),
    title: String(i.title || "").slice(0, 80),
    category: String(i.category || "").slice(0, 30),
    description: String(i.description || "").slice(0, 200),
    mode: i.mode === "swap" ? "swap" : "borrow",
  }));
  const valid = new Set(inventory.map((i) => i.id));

  try {
    const out = await askJson({
      system: SYSTEM,
      content: `Need: ${query.slice(0, 300)}\n\nInventory:\n${JSON.stringify(inventory)}`,
    });
    const matches = (Array.isArray(out.matches) ? out.matches : [])
      .filter((m) => m && valid.has(String(m.id)))
      .slice(0, 5)
      .map((m) => ({ id: String(m.id), reason: String(m.reason || "").slice(0, 120) }));
    return res.status(200).json({ source: "ai", interpretation: String(out.interpretation || "").slice(0, 160), matches });
  } catch (e) {
    return res.status(e.status || 502).json({ error: "AI unavailable" });
  }
}
