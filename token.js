// Gives the app a short-lived ticket to talk to your private ElevenLabs agent.
// Your ElevenLabs API key stays here on the server and never reaches the phone.
import { checkPasscode, noStore } from "./_lib.js";

export default async function handler(req, res) {
  noStore(res);
  if (req.method !== "GET") return res.status(405).json({ error: "Use GET" });
  if (!checkPasscode(req, res)) return;

  const apiKey = process.env.ELEVENLABS_API_KEY;
  const agentId = process.env.ELEVENLABS_AGENT_ID;
  if (!apiKey || !agentId) {
    return res.status(500).json({
      error: "ELEVENLABS_API_KEY or ELEVENLABS_AGENT_ID is missing in Vercel (setup guide, step 4).",
    });
  }

  try {
    const r = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(agentId)}`,
      { headers: { "xi-api-key": apiKey } }
    );
    if (!r.ok) {
      const detail = (await r.text()).slice(0, 300);
      return res.status(502).json({ error: `ElevenLabs refused (${r.status}). ${detail}` });
    }
    const body = await r.json();
    if (!body.token) return res.status(502).json({ error: "ElevenLabs sent no token." });
    return res.status(200).json({ token: body.token });
  } catch (e) {
    return res.status(502).json({ error: `Could not reach ElevenLabs: ${e.message}` });
  }
}
