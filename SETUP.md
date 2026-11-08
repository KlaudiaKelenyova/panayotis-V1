# Panayotis v1 — your setup guide 🇬🇷

About an hour, once. Do steps 1–4 on a computer (much easier), step 5 on your iPhone.
Button names in these websites change now and then, so if something is called slightly differently, look for the closest match, or send me a screenshot.

**What's in the folder**
| File | What it is |
|---|---|
| `index.html`, `app.js`, `styles.css` | The app itself |
| `api/` | Tiny server bits that keep your keys secret |
| `agent/PANAYOTIS_PROMPT.md` | Panayotis's personality and teaching rules |
| `vendor/`, `icons/`, `manifest.webmanifest` | Voice library, app icon, home-screen settings |

**Accounts you'll create:** ElevenLabs (voice), Anthropic (reads your lesson photos, optional), GitHub (stores the code), Vercel (puts the app online, free).

---

## Step 1 — Build Panayotis in ElevenLabs (20 min)

1. Sign up at **elevenlabs.io** and open **Agents** (ElevenAgents).
2. **Create agent** → start from blank → name it **Panayotis**.
3. **System prompt:** open `agent/PANAYOTIS_PROMPT.md`, copy the part between the two `---` lines, paste it in.
4. **First message:** leave it **empty**, so you start the conversation ("Hello Panayotis, today…").
5. **Language:** keep **English** as the main language, and add **Greek** as an additional language.
6. **Voice tab → default voice:** pick a natural **English** voice (this is Panayotis explaining things). Tip: in the Voice Library filter by English and listen to a few; a calm male voice suits him.
7. **Voice tab → Multi-voice support → Add voice:**
   - Voice label: `Greek` (exactly like this, capital G)
   - Voice: a **native Greek** voice from the Voice Library (filter language: Greek)
   - Model family: **Multilingual**
   - Language: **Greek**
   - Description: `For every Greek word, phrase or sentence`

   This is the trick that gives you a real Greek accent for Greek and a normal English accent for English. 🎯
8. **Dynamic variables:** the dashboard spots `{{learner_name}}`, `{{session_mode}}`, `{{topic}}`, `{{lesson}}` from the prompt. Give them test values so you can try him in the dashboard: `Klaudia`, `free`, `greetings`, `No lesson material for this session.`
9. **Security / Authentication:** turn **authentication ON** (makes him private, so only your app can call him).
10. Click **Test** and have a 1-minute chat to hear both voices.
11. Copy the **Agent ID** (starts with `agent_`). Keep it in a note.
12. Profile → **API keys** → create a key with access to Agents. Copy it into the same note. 🔒 Treat it like a password.

## Step 2 — Anthropic key for lesson photos (5 min, optional)

Skip this if you'll only paste text. Otherwise:
1. Sign up at **platform.claude.com** → **API keys** → **Create key**. Copy it.
2. **Billing:** add a small amount of credit (e.g. $5). Reading one lesson costs roughly 1–2 cents.

## Step 3 — Put the code on GitHub (10 min)

1. Sign up at **github.com**.
2. **New repository** → name `panayotis` → **Private** → Create.
3. Click **uploading an existing file**.
4. Unzip `panayotis-v1.zip` on your computer, open the folder, select **everything inside it** (all files and folders) and drag it into the GitHub page. Don't upload the zip itself.
5. **Commit changes.**

## Step 4 — Put it online with Vercel (10 min)

1. Go to **vercel.com** → sign up **with GitHub** (free Hobby plan).
2. **Add New → Project** → import `panayotis`.
3. Framework preset: **Other**. Leave build settings empty.
4. Open **Environment Variables** and add these four:

   | Name | Value |
   |---|---|
   | `ELEVENLABS_API_KEY` | your ElevenLabs key (step 1.12) |
   | `ELEVENLABS_AGENT_ID` | your agent ID (step 1.11) |
   | `ANTHROPIC_API_KEY` | your Anthropic key (step 2), or skip |
   | `APP_PASSCODE` | a passcode you invent, letters and numbers only, e.g. `opa2026yamas` |

5. **Deploy.** After a minute you get an address like `panayotis-abc123.vercel.app`. 🎉

Changed a variable later? Vercel → your project → **Deployments** → ⋯ → **Redeploy**, so the change takes effect.

## Step 5 — On your iPhone (5 min)

1. Open your Vercel address in **Safari**.
2. It opens on **Settings**: type your name and your `APP_PASSCODE` → **Test connection** → you want "All good!".
3. Tap **Share ⬆️ → Add to Home Screen**. Panayotis now has his own icon.
4. Parked, first test: **Practise → Free talk → Start → Allow microphone** → say *"Hello Panayotis, today I want to practise greetings and numbers."*

## How you'll use it

**🗣️ Free talk:** open, tap Start, say what you want to practise.
**📚 Prepare for class:** after school → **Lessons** → 📸 photos of the pages (and/or paste text) → **Make lesson notes** → fix anything wrong → **Save**. Next drive: **Practise → From my lessons** → tick the lesson(s) → Start → "let's practise!"
**💾 Backup:** lessons live on your phone only, so tap **Save backup** every couple of weeks.

**In the car**
- Set it up before driving, phone in a holder, screen on (the app tries to keep the screen awake).
- The app won't show on the CarPlay screen. If your phone's audio goes through the car, you'll hear him through the speakers, but I don't know exactly how your car handles mic + audio from a web app, so test it once while parked.
- Say "stop" or "wait" and he goes quiet. Tap End when you arrive.

## Troubleshooting

| You see | Fix |
|---|---|
| "Wrong passcode" | The passcode in Settings must match `APP_PASSCODE` exactly |
| "…missing in Vercel" | Add that variable in Vercel, then Redeploy |
| "ElevenLabs refused (401)" | API key wrong or missing Agents access, make a new key |
| "Microphone blocked" | iPhone Settings → Safari → Microphone → Allow |
| Greek words in an English accent | The multi-voice label must be exactly `Greek` |
| He doesn't understand your Greek | In ElevenLabs, check Greek is added as a language; try turning on the **Language detection** tool |
| He talks too fast | Voice tab → speed, set a bit lower |
| Photo reading fails | Check `ANTHROPIC_API_KEY` and credit; try clearer, flatter photos |

## Costs, roughly
- ElevenLabs: free plan has 15 min/month for testing; Creator is $22/month for 275 min; extra minutes about $0.08.
- Anthropic: about 1–2 cents per lesson read.
- GitHub + Vercel: free.

## Ideas for v2
Progress tracking ("words you keep missing"), lessons synced between phone and laptop, a phone number so you can literally *call* Panayotis from CarPlay, more languages.
