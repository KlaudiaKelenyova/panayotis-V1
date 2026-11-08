// "Test connection" button in Settings: says which keys are set, never shows them.
import { checkPasscode, noStore } from "./_lib.js";

export default async function handler(req, res) {
  noStore(res);
  if (!checkPasscode(req, res)) return;
  return res.status(200).json({
    passcode: true,
    elevenlabsKey: Boolean(process.env.ELEVENLABS_API_KEY),
    agentId: Boolean(process.env.ELEVENLABS_AGENT_ID),
    anthropicKey: Boolean(process.env.ANTHROPIC_API_KEY),
  });
}
