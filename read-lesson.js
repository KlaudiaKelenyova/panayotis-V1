// "Prepare for class": turns photos of your school pages (and/or pasted text)
// into clean lesson notes that Panayotis can teach from.
import { checkPasscode, noStore } from "./_lib.js";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
const API_VERSION = process.env.ANTHROPIC_VERSION || "2026-10-21";
const MAX_IMAGES = 4;
const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

const INSTRUCTIONS = `You turn material from a Greek language-school lesson (photos of pages, a whiteboard, handwritten notes, and/or pasted text) into clean study notes for a voice tutor called Panayotis. The learner is a beginner whose base language is English.

Reply with ONLY a JSON object, no other text:
{"title": "<short English title, max 6 words>", "notes": "<the notes as plain text>"}

Write "notes" in exactly this layout (leave out a section if the material has nothing for it):
TOPIC: <one line in English>
VOCABULARY:
- <Greek word> = <English>
PHRASES:
- <Greek phrase> = <English>
GRAMMAR:
- <short English explanation, with Greek examples>
NUMBERS:
- <digit> = <Greek word>
EXERCISES SEEN:
- <short description of any exercise types on the page>

Rules:
- Copy Greek exactly as written, in the Greek alphabet with its accent marks. Never add Latin transliteration.
- For nouns, keep the article if the page shows it (ο / η / το).
- Fix obvious scanning glitches, but do not invent words or rules that are not in the material.
- If something is unreadable, write [unclear] instead of guessing.
- Keep English translations short.`;

export default async function handler(req, res) {
  noStore(res);
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });
  if (!checkPasscode(req, res)) return;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "ANTHROPIC_API_KEY is missing in Vercel (setup guide, step 4)." });

  const body = typeof req.body === "string" ? safeJson(req.body) : req.body || {};
  const images = Array.isArray(body.images) ? body.images.slice(0, MAX_IMAGES) : [];
  const text = typeof body.text === "string" ? body.text.slice(0, 20000).trim() : "";

  const content = [];
  for (const img of images) {
    if (!img || typeof img.data !== "string" || !OK_TYPES.includes(img.mediaType)) {
      return res.status(400).json({ error: "One of the photos is not a supported image." });
    }
    content.push({ type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } });
  }
  if (!content.length && !text) return res.status(400).json({ error: "Add a photo or some text first." });
  content.push({
    type: "text",
    text: (text ? `Pasted lesson text:\n${text}\n\n` : "") + "Make the lesson notes now.",
  });

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": API_VERSION,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 6000,
        system: INSTRUCTIONS,
        messages: [{ role: "user", content }],
      }),
    });
    if (!r.ok) {
      const detail = (await r.text()).slice(0, 300);
      return res.status(502).json({ error: `Claude refused (${r.status}). ${detail}` });
    }
    const data = await r.json();
    const raw = (data.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    return res.status(200).json(parseLesson(raw));
  } catch (e) {
    return res.status(502).json({ error: `Could not reach Claude: ${e.message}` });
  }
}

function safeJson(s) {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
}

// Pulls {title, notes} out of the reply, even if it came wrapped in ```json fences.
export function parseLesson(raw) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start !== -1 && end > start) {
    const parsed = safeJson(raw.slice(start, end + 1));
    if (parsed && typeof parsed.notes === "string" && parsed.notes.trim()) {
      return {
        title: String(parsed.title || "New lesson").slice(0, 80),
        notes: parsed.notes.trim(),
      };
    }
  }
  return { title: "New lesson", notes: raw || "(nothing came back — try a clearer photo)" };
}
