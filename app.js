// Panayotis v1 — the app that runs on your phone.
// Voice: ElevenLabs agent (loaded as window.ElevenLabsClient from vendor/).
// Lesson photos: read by Claude through /api/read-lesson.

const { Conversation } = window.ElevenLabsClient;

const MAX_LESSON_CHARS = 12000; // keeps the teacher focused and the session snappy
const MAX_PHOTOS = 4;

// ---------- tiny storage helper (works even if the phone blocks storage) ----------
const memory = {};
const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem("panayotis." + key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return key in memory ? memory[key] : fallback;
    }
  },
  set(key, value) {
    memory[key] = value;
    try {
      localStorage.setItem("panayotis." + key, JSON.stringify(value));
    } catch {
      /* storage blocked: keep it in memory for this visit */
    }
  },
};

const $ = (id) => document.getElementById(id);
const state = {
  mode: "free",
  conversation: null,
  muted: false,
  wakeLock: null,
  photos: [], // [{mediaType, data, preview}]
  editingId: null, // set while you edit a saved lesson
  bubbles: new Map(), // response_id -> element
};

// ---------- helpers ----------
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2600);
}

function setStatus(el, msg, kind = "") {
  el.textContent = msg;
  el.classList.remove("err", "good");
  if (kind) el.classList.add(kind);
}

function settings() {
  return store.get("settings", { name: "Klaudia", passcode: "" });
}

async function api(path, options = {}) {
  const { passcode } = settings();
  if (!passcode) throw new Error("Add your app passcode in Settings first.");
  const res = await fetch(path, {
    ...options,
    headers: { "x-app-passcode": passcode, ...(options.headers || {}) },
  });
  let body = {};
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok) throw new Error(body.error || `Server error ${res.status}`);
  return body;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Shows Panayotis's <Greek>...</Greek> parts in gold, hides the tags.
function prettify(text) {
  return escapeHtml(text)
    .replace(/&lt;Greek&gt;([\s\S]*?)&lt;\/Greek&gt;/gi, '<span class="greek">$1</span>')
    .replace(/&lt;\/?[A-Za-z]+&gt;/g, "");
}

// ---------- navigation ----------
function showView(name) {
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === name));
  if (name === "practise") renderPicks();
  if (name === "lessons") renderLessons();
  window.scrollTo({ top: 0 });
}
document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => showView(t.dataset.view)));
document.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => showView(b.dataset.goto)));

// ---------- practise: mode switch ----------
document.querySelectorAll(".seg-btn").forEach((b) =>
  b.addEventListener("click", () => {
    state.mode = b.dataset.mode;
    document.querySelectorAll(".seg-btn").forEach((x) => {
      x.classList.toggle("active", x === b);
      x.setAttribute("aria-selected", String(x === b));
    });
    $("free-box").classList.toggle("hidden", state.mode !== "free");
    $("lesson-box").classList.toggle("hidden", state.mode !== "lesson");
    renderPicks();
  })
);

function lessons() {
  return store.get("lessons", []);
}

function renderPicks() {
  const list = lessons();
  const box = $("lesson-picks");
  box.innerHTML = "";
  $("no-lessons").classList.toggle("hidden", list.length > 0);
  list.forEach((l, i) => {
    const row = document.createElement("label");
    row.className = "pick";
    row.innerHTML = `<input type="checkbox" value="${l.id}" ${i === 0 ? "checked" : ""}>
      <span>${escapeHtml(l.title)}<small>${new Date(l.date).toLocaleDateString()}</small></span>`;
    box.appendChild(row);
  });
}

function pickedLessonText() {
  const ids = [...document.querySelectorAll("#lesson-picks input:checked")].map((c) => c.value);
  const chosen = lessons().filter((l) => ids.includes(l.id));
  let text = chosen.map((l) => `### ${l.title}\n${l.notes}`).join("\n\n");
  if (text.length > MAX_LESSON_CHARS) {
    text = text.slice(0, MAX_LESSON_CHARS);
    toast("That's a lot of material, using the first part only");
  }
  return { text, count: chosen.length };
}

// ---------- practise: the conversation ----------
const talkBtn = $("talk-btn");
const statusEl = $("status");

function setTalkLook(look) {
  talkBtn.classList.remove("live", "listening", "speaking", "connecting");
  if (look !== "idle") talkBtn.classList.add("live", look);
  talkBtn.querySelector(".talk-label").textContent = look === "idle" ? "Start" : "End";
  $("mute-btn").classList.toggle("hidden", look === "idle");
}

talkBtn.addEventListener("click", () => (state.conversation ? stopTalking() : startTalking()));

async function startTalking() {
  const { name } = settings();
  let sessionMode = state.mode;
  let lessonText = "No lesson material for this session.";
  const topic = $("topic").value.trim() || "none given, ask her what she wants to practise";

  if (state.mode === "lesson") {
    const { text, count } = pickedLessonText();
    if (!count) {
      toast("Tick at least one lesson first");
      return;
    }
    lessonText = text;
  }

  setTalkLook("connecting");
  setStatus(statusEl, "Connecting to Panayotis…");
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("No microphone access here. Open the app from its https:// address in Safari.");
    }
    // Ask for the mic first so iPhone shows its permission prompt right away.
    const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    mic.getTracks().forEach((t) => t.stop());

    const { token } = await api("/api/token");
    clearCaptions();

    state.conversation = await Conversation.startSession({
      conversationToken: token,
      dynamicVariables: {
        learner_name: name || "Klaudia",
        session_mode: sessionMode,
        topic: state.mode === "lesson" ? "today's lesson material" : topic,
        lesson: lessonText,
      },
      onConnect: () => {
        setTalkLook("listening");
        setStatus(statusEl, state.mode === "lesson" ? "Connected. Say “let's practise!”" : "Connected. Say hi to Panayotis 👋");
        keepScreenOn();
      },
      onModeChange: ({ mode }) => {
        if (!state.conversation) return;
        setTalkLook(mode === "speaking" ? "speaking" : "listening");
        setStatus(statusEl, mode === "speaking" ? "Panayotis is talking…" : state.muted ? "You're muted" : "Your turn, I'm listening");
      },
      onMessage: (msg) => addCaption(msg),
      onError: (message) => {
        console.error("Conversation error:", message);
        setStatus(statusEl, "Hmm, something went wrong: " + message, "err");
      },
      onDisconnect: () => {
        state.conversation = null;
        state.muted = false;
        setTalkLook("idle");
        if (!statusEl.classList.contains("err")) setStatus(statusEl, "Τα λέμε! Tap Start for another round");
        releaseScreen();
      },
    });
  } catch (e) {
    state.conversation = null;
    setTalkLook("idle");
    const msg = /Permission|NotAllowed/i.test(e.name + e.message)
      ? "Microphone blocked. iPhone Settings → Safari → Microphone → Allow."
      : e.message;
    setStatus(statusEl, msg, "err");
    releaseScreen();
  }
}

async function stopTalking() {
  const c = state.conversation;
  state.conversation = null;
  setTalkLook("idle");
  setStatus(statusEl, "Τα λέμε! Tap Start for another round");
  releaseScreen();
  try {
    await c?.endSession();
  } catch {
    /* already closed */
  }
}

$("mute-btn").addEventListener("click", () => {
  if (!state.conversation) return;
  state.muted = !state.muted;
  state.conversation.setMicMuted(state.muted);
  $("mute-btn").setAttribute("aria-pressed", String(state.muted));
  $("mute-btn").textContent = state.muted ? "🔇 Unmute me" : "🎙️ Mute me";
  setStatus(statusEl, state.muted ? "You're muted" : "Your turn, I'm listening");
});

// ---------- captions ----------
$("captions-btn").addEventListener("click", () => {
  const box = $("captions");
  const on = box.classList.toggle("hidden") === false;
  $("captions-btn").setAttribute("aria-pressed", String(on));
});

function clearCaptions() {
  $("captions").innerHTML = "";
  state.bubbles.clear();
}

function addCaption(msg) {
  if (!msg || !msg.message) return;
  const isMe = msg.role === "user" || msg.source === "user";
  const box = $("captions");
  const key = !isMe && msg.response_id ? msg.response_id : null;
  let el = key ? state.bubbles.get(key) : null;
  if (!el) {
    el = document.createElement("div");
    el.className = "bubble " + (isMe ? "me" : "ai");
    box.appendChild(el);
    if (key) state.bubbles.set(key, el);
  }
  el.innerHTML = prettify(msg.message);
  box.scrollTop = box.scrollHeight;
}

// ---------- keep the screen awake while talking ----------
async function keepScreenOn() {
  try {
    if ("wakeLock" in navigator) state.wakeLock = await navigator.wakeLock.request("screen");
  } catch {
    /* not supported, fine */
  }
}
function releaseScreen() {
  try {
    state.wakeLock?.release();
  } catch {
    /* ignore */
  }
  state.wakeLock = null;
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.conversation && !state.wakeLock) keepScreenOn();
});

// ---------- lessons: photos → notes ----------
$("photo-input").addEventListener("change", async (e) => {
  const files = [...e.target.files].slice(0, MAX_PHOTOS - state.photos.length);
  if (e.target.files.length > files.length) toast(`Max ${MAX_PHOTOS} photos per lesson`);
  for (const f of files) {
    try {
      state.photos.push(await shrinkPhoto(f));
    } catch {
      toast("Couldn't open one of the photos");
    }
  }
  e.target.value = "";
  renderThumbs();
});

function renderThumbs() {
  const box = $("thumbs");
  box.innerHTML = "";
  state.photos.forEach((p, i) => {
    const img = document.createElement("img");
    img.src = p.preview;
    img.alt = `Photo ${i + 1} (tap to remove)`;
    img.title = "Tap to remove";
    img.addEventListener("click", () => {
      state.photos.splice(i, 1);
      renderThumbs();
    });
    box.appendChild(img);
  });
}

// Phone photos are huge; shrink to a size Claude reads well and the server accepts.
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const maxEdge = 1800;
      const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      URL.revokeObjectURL(url);
      resolve({ mediaType: "image/jpeg", data: dataUrl.split(",")[1], preview: dataUrl });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}

$("read-btn").addEventListener("click", async () => {
  const text = $("paste-text").value.trim();
  const rs = $("read-status");
  if (!state.photos.length && !text) {
    setStatus(rs, "Add a photo or some text first.", "err");
    return;
  }
  const btn = $("read-btn");
  btn.disabled = true;
  setStatus(rs, "Reading your lesson… (up to a minute)");
  try {
    const result = await api("/api/read-lesson", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ images: state.photos.map(({ mediaType, data }) => ({ mediaType, data })), text }),
    });
    state.editingId = null;
    $("review-title").value = result.title;
    $("review-notes").value = result.notes;
    $("review-box").classList.remove("hidden");
    setStatus(rs, "Done! Check the notes below.", "good");
    $("review-box").scrollIntoView({ behavior: "smooth" });
  } catch (e) {
    setStatus(rs, e.message, "err");
  } finally {
    btn.disabled = false;
  }
});

$("save-lesson").addEventListener("click", () => {
  const notes = $("review-notes").value.trim();
  if (!notes) return toast("The notes are empty");
  const list = lessons();
  const title = $("review-title").value.trim() || "Lesson " + (list.length + 1);
  const existing = state.editingId && list.find((l) => l.id === state.editingId);
  if (existing) {
    existing.title = title;
    existing.notes = notes;
  } else {
    list.unshift({ id: String(Date.now()), title, notes, date: new Date().toISOString() });
  }
  store.set("lessons", list);
  resetAddLesson();
  renderLessons();
  toast("Saved! It's ready in Practise → From my lessons");
});

$("discard-lesson").addEventListener("click", resetAddLesson);

function resetAddLesson() {
  state.editingId = null;
  state.photos = [];
  renderThumbs();
  $("paste-text").value = "";
  $("review-box").classList.add("hidden");
  setStatus($("read-status"), "");
}

function renderLessons() {
  const list = lessons();
  const box = $("lesson-list");
  box.innerHTML = "";
  $("lesson-empty").classList.toggle("hidden", list.length > 0);
  list.forEach((l) => {
    const d = document.createElement("details");
    d.className = "lesson";
    d.innerHTML = `<summary><b>${escapeHtml(l.title)}</b><small>${new Date(l.date).toLocaleDateString()}</small></summary>
      <div class="body">
        <pre>${escapeHtml(l.notes)}</pre>
        <div class="row">
          <button class="ghost" data-act="edit">✏️ Edit</button>
          <button class="ghost danger" data-act="delete">🗑️ Delete</button>
        </div>
      </div>`;
    d.querySelector('[data-act="delete"]').addEventListener("click", () => {
      if (!confirm(`Delete “${l.title}”?`)) return;
      store.set("lessons", lessons().filter((x) => x.id !== l.id));
      renderLessons();
    });
    d.querySelector('[data-act="edit"]').addEventListener("click", () => {
      state.editingId = l.id;
      $("review-title").value = l.title;
      $("review-notes").value = l.notes;
      $("review-box").classList.remove("hidden");
      $("review-box").scrollIntoView({ behavior: "smooth" });
      toast("Edit, then tap Save lesson");
    });
    box.appendChild(d);
  });
}

// ---------- backup ----------
$("export-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ app: "panayotis", version: 1, lessons: lessons() }, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `panayotis-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

$("import-input").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const incoming = Array.isArray(data.lessons) ? data.lessons : [];
    const valid = incoming.filter((l) => l && typeof l.notes === "string" && l.id);
    const known = new Set(lessons().map((l) => l.id));
    const merged = [...lessons(), ...valid.filter((l) => !known.has(l.id))].sort((a, b) =>
      String(b.date).localeCompare(String(a.date))
    );
    store.set("lessons", merged);
    renderLessons();
    toast(`Restored ${valid.length} lesson(s)`);
  } catch {
    toast("That doesn't look like a Panayotis backup");
  }
});

// ---------- settings ----------
function loadSettings() {
  const s = settings();
  $("name-input").value = s.name || "";
  $("pass-input").value = s.passcode || "";
}

$("save-settings").addEventListener("click", () => {
  store.set("settings", { name: $("name-input").value.trim() || "Klaudia", passcode: $("pass-input").value.trim() });
  toast("Saved");
});

$("test-btn").addEventListener("click", async () => {
  const el = $("settings-status");
  store.set("settings", { name: $("name-input").value.trim() || "Klaudia", passcode: $("pass-input").value.trim() });
  setStatus(el, "Checking…");
  try {
    const h = await api("/api/health");
    const missing = [];
    if (!h.elevenlabsKey) missing.push("ELEVENLABS_API_KEY");
    if (!h.agentId) missing.push("ELEVENLABS_AGENT_ID");
    if (!h.anthropicKey) missing.push("ANTHROPIC_API_KEY (only needed for photos)");
    if (missing.length) setStatus(el, "Passcode OK, but missing in Vercel: " + missing.join(", "), "err");
    else setStatus(el, "All good! Panayotis is ready 🎉", "good");
  } catch (e) {
    setStatus(el, e.message, "err");
  }
});

// ---------- start ----------
loadSettings();
renderPicks();
if (!settings().passcode) {
  showView("settings");
  setStatus($("settings-status"), "First time? Enter your name and app passcode, then tap Test connection.");
}
