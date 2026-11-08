// Shared helpers for the API routes. Files starting with "_" are not routes on Vercel.
import crypto from "node:crypto";

// Every request from the app carries the passcode you chose, so strangers
// who find your app's address can't use up your ElevenLabs minutes.
export function checkPasscode(req, res) {
  const expected = process.env.APP_PASSCODE;
  if (!expected) {
    res.status(500).json({ error: "APP_PASSCODE is not set in Vercel yet (setup guide, step 4)." });
    return false;
  }
  const given = String(req.headers["x-app-passcode"] || "");
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    res.status(401).json({ error: "Wrong passcode. Check it in Settings." });
    return false;
  }
  return true;
}

export function noStore(res) {
  res.setHeader("Cache-Control", "no-store");
}
