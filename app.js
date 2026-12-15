const STORAGE_KEY = "oracle8_daily_state_v1";
const SEGMENT_PAUSE_MS = 2000;

const WORD_POOL = [
  {
    word: "Equanimity",
    pos: "noun",
    phonetic: "/ˌiː.kwəˈnɪm.ə.ti/",
    definition: "Mental calmness, composure, and evenness of temper, especially in a difficult situation.",
    example: "She faced the sudden delay with remarkable equanimity."
  },
  {
    word: "Ephemeral",
    pos: "adjective",
    phonetic: "/ɪˈfem.ər.əl/",
    definition: "Lasting for a very short time.",
    example: "Morning mist over the valley is beautiful but ephemeral."
  },
  {
    word: "Candor",
    pos: "noun",
    phonetic: "/ˈkæn.dər/",
    definition: "The quality of being open, sincere, and honest in expression.",
    example: "I appreciated her candor when discussing how we could improve the project."
  },
  {
    word: "Resilient",
    pos: "adjective",
    phonetic: "/rɪˈzɪl.i.ənt/",
    definition: "Able to withstand or recover quickly from difficult conditions.",
    example: "Small coastal towns often prove remarkably resilient after rough weather."
  },
  {
    word: "Ubiquitous",
    pos: "adjective",
    phonetic: "/juːˈbɪk.wɪ.təs/",
    definition: "Present, appearing, or found everywhere.",
    example: "Pocket-sized maps have become ubiquitous among travelers."
  },
  {
    word: "Luminous",
    pos: "adjective",
    phonetic: "/ˈluː.mɪ.nəs/",
    definition: "Full of or shedding light; bright or shining, especially in the dark.",
    example: "A luminous crescent moon hung above the quiet harbor."
  },
  {
    word: "Pragmatic",
    pos: "adjective",
    phonetic: "/præɡˈmæt.ɪk/",
    definition: "Dealing with things sensibly and realistically in a way that is based on practical rather than theoretical considerations.",
    example: "They took a pragmatic approach and started with the simplest fix first."
  },
  {
    word: "Sanguine",
    pos: "adjective",
    phonetic: "/ˈsæŋ.ɡwɪn/",
    definition: "Optimistic or positive, especially in an apparently bad or difficult situation.",
    example: "Despite the rainy forecast, he remained sanguine about the weekend hike."
  },
  {
    word: "Lucid",
    pos: "adjective",
    phonetic: "/ˈluː.sɪd/",
    definition: "Expressed clearly; easy to understand.",
    example: "Her explanation of the rule was concise and lucid."
  },
  {
    word: "Fortitude",
    pos: "noun",
    phonetic: "/ˈfɔː.tɪ.tjuːd/",
    definition: "Courage and endurance in pain or adversity.",
    example: "Completing the long climb required quiet fortitude."
  },
  {
    word: "Meticulous",
    pos: "adjective",
    phonetic: "/məˈtɪk.jə.ləs/",
    definition: "Showing great attention to detail; very careful and precise.",
    example: "He kept meticulous notes on every pronunciation rule he practiced."
  },
  {
    word: "Serendipity",
    pos: "noun",
    phonetic: "/ˌser.ənˈdɪp.ə.ti/",
    definition: "The occurrence of events by chance in a happy or beneficial way.",
    example: "Finding that quiet bookshop was pure serendipity."
  }
];

const todayPill = document.getElementById("todayPill");
const eightBall = document.getElementById("eightBall");
const ballWindow = document.getElementById("ballWindow");
const windowContent = document.getElementById("windowContent");
const windowSub = document.getElementById("windowSub");
const stageHint = document.getElementById("stageHint");
const definitionCard = document.getElementById("definitionCard");
const posBadge = document.getElementById("posBadge");
const phoneticText = document.getElementById("phoneticText");
const lockStatus = document.getElementById("lockStatus");
const definitionText = document.getElementById("definitionText");
const exampleText = document.getElementById("exampleText");
const nextWordCountdown = document.getElementById("nextWordCountdown");
const speakAllBtn = document.getElementById("speakAllBtn");
const speakAllLabel = document.getElementById("speakAllLabel");
const audioBar = document.getElementById("audioBar");
const audioChips = document.querySelectorAll(".audio-chip");
const audioStatus = document.getElementById("audioStatus");

let activeDateKey = getLocalDateKey();
let isAnimating = false;
let currentRevealedEntry = null;
let speechSessionId = 0;
let pauseTimerId = null;

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatReadableDate(date = new Date()) {
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric"
  });
}

function hashDateKey(dateKey) {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getWordForDateKey(dateKey) {
  const idx = hashDateKey(dateKey) % WORD_POOL.length;
  return WORD_POOL[idx];
}

function loadSavedState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveRevealedState(dateKey, entry) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        revealedDate: dateKey,
        entry
      })
    );
  } catch {
    // Ignore storage errors
  }
}

function clearSpeechHighlight() {
  speakAllBtn.classList.remove("is-speaking");
  audioChips.forEach((chip) => chip.classList.remove("is-speaking"));
}

function stopSpeech(resetStatus = true) {
  speechSessionId += 1;
  if (pauseTimerId !== null) {
    window.clearTimeout(pauseTimerId);
    pauseTimerId = null;
  }
  clearSpeechHighlight();
  if (speakAllLabel) {
    speakAllLabel.textContent = "Listen";
  }
  if (resetStatus && audioStatus) {
    audioStatus.hidden = true;
    audioStatus.textContent = "";
  }
  if ("speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speech errors
    }
  }
}

function setAudioStatus(message) {
  if (!audioStatus) return;
  if (!message) {
    audioStatus.hidden = true;
    audioStatus.textContent = "";
    return;
  }
  audioStatus.hidden = false;
  audioStatus.textContent = message;
}

let cachedVoices = [];

function refreshVoicesList() {
  if (!("speechSynthesis" in window)) return [];
  try {
    const list = window.speechSynthesis.getVoices() || [];
    if (list.length) {
      cachedVoices = list;
    }
  } catch {}
  return cachedVoices.length ? cachedVoices : (window.speechSynthesis.getVoices() || []);
}

if ("speechSynthesis" in window && typeof window.speechSynthesis.addEventListener === "function") {
  window.speechSynthesis.addEventListener("voiceschanged", () => {
    refreshVoicesList();
  });
}

function waitForVoicesReady(maxWaitMs = 450) {
  return new Promise((resolve) => {
    const current = refreshVoicesList();
    if (current.length) {
      resolve(current);
      return;
    }
    let resolved = false;
    const done = (v) => {
      if (resolved) return;
      resolved = true;
      resolve(v || []);
    };
    const onChanged = () => {
      const list = refreshVoicesList();
      if (list.length) {
        if (typeof window.speechSynthesis.removeEventListener === "function") {
          window.speechSynthesis.removeEventListener("voiceschanged", onChanged);
        }
        done(list);
      }
    };
    if (typeof window.speechSynthesis.addEventListener === "function") {
      window.speechSynthesis.addEventListener("voiceschanged", onChanged);
    }
    window.setTimeout(() => {
      if (typeof window.speechSynthesis.removeEventListener === "function") {
        window.speechSynthesis.removeEventListener("voiceschanged", onChanged);
      }
      done(refreshVoicesList());
    }, maxWaitMs);
  });
}

function pickEnglishVoice() {
  if (!("speechSynthesis" in window)) return null;
  const voices = refreshVoicesList();
  if (!voices.length) return null;

  const preferredNames = [
    /google us english/i,
    /samantha/i,
    /daniel/i,
    /karen/i,
    /moira/i,
    /natural/i,
    /enhanced/i
  ];

  const englishVoices = voices.filter((v) => /^en[-_]/i.test(v.lang));
  const pool = englishVoices.length ? englishVoices : voices;

  for (const pattern of preferredNames) {
    const match = pool.find((v) => pattern.test(v.name));
    if (match) return match;
  }

  return (
    pool.find((v) => /^en[-_]US$/i.test(v.lang)) ||
    pool.find((v) => /^en[-_]GB$/i.test(v.lang)) ||
    pool[0] ||
    null
  );
}

async function speakSingleUtterance(text, sessionId, rate = 0.94) {
  if (sessionId !== speechSessionId || !("speechSynthesis" in window)) {
    return false;
  }

  await waitForVoicesReady(350);
  if (sessionId !== speechSessionId) return false;

  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickEnglishVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || "en-US";
    utterance.rate = rate;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };

    utterance.onend = () => finish(true);
    utterance.onerror = () => finish(false);

    try {
      // Avoid calling cancel() when queue is already idle so first-click audio isn't clipped
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
      window.speechSynthesis.resume();
      window.speechSynthesis.speak(utterance);
    } catch {
      finish(false);
    }
  });
}

function waitWithPause(ms, sessionId) {
  return new Promise((resolve) => {
    if (sessionId !== speechSessionId) {
      resolve(false);
      return;
    }
    pauseTimerId = window.setTimeout(() => {
      pauseTimerId = null;
      resolve(sessionId === speechSessionId);
    }, ms);
  });
}

function getSegmentText(entry, part) {
  if (!entry) return "";
  if (part === "word") return entry.word;
  if (part === "definition") return entry.definition;
  if (part === "example") return entry.example;
  return "";
}

async function speakSequence(segments) {
  if (!currentRevealedEntry) return;
  const supportsSpeech = "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
  if (!supportsSpeech) {
    setAudioStatus("Text-to-speech is not supported in this browser.");
    return;
  }

  const wasSpeaking = speakAllBtn.classList.contains("is-speaking") ||
    Array.from(audioChips).some((c) => c.classList.contains("is-speaking"));
  stopSpeech(true);
  if (wasSpeaking) return;

  const sessionId = ++speechSessionId;
  speakAllBtn.classList.add("is-speaking");
  speakAllLabel.textContent = "Stop";

  for (let i = 0; i < segments.length; i += 1) {
    if (sessionId !== speechSessionId) break;
    const seg = segments[i];
    const text = getSegmentText(currentRevealedEntry, seg);
    if (!text) continue;

    audioChips.forEach((chip) => {
      chip.classList.toggle("is-speaking", chip.dataset.speak === seg);
    });

    const labelMap = {
      word: "Speaking word...",
      definition: "Speaking definition...",
      example: "Speaking example..."
    };
    setAudioStatus(labelMap[seg] || "Speaking...");

    const rate = seg === "word" ? 0.88 : 0.95;
    await speakSingleUtterance(text, sessionId, rate);

    if (sessionId !== speechSessionId) break;
    if (i < segments.length - 1) {
      setAudioStatus("Pausing for 2 seconds...");
      const continued = await waitWithPause(SEGMENT_PAUSE_MS, sessionId);
      if (!continued) break;
    }
  }

  if (sessionId === speechSessionId) {
    clearSpeechHighlight();
    speakAllLabel.textContent = "Listen";
    setAudioStatus("");
  }
}

function renderLockedState() {
  currentRevealedEntry = null;
  stopSpeech(true);
  adjustBallRadiusForWord("");
  ballWindow.classList.remove("ball-window--active");
  windowContent.className = "window-prompt";
  windowContent.textContent = "Shake / Tap";
  windowSub.textContent = "Daily Oracle";
  windowSub.hidden = false;

  stageHint.textContent = "Tap the orb or shake your device to reveal today’s word.";
  definitionCard.classList.add("card--locked");
  posBadge.textContent = "daily entry";
  phoneticText.textContent = "";
  lockStatus.textContent = "Sealed until revealed";
  speakAllBtn.hidden = true;
  audioBar.hidden = true;
  definitionText.textContent =
    "Shake or tap the Magic 8-Ball above to reveal today’s English word, its meaning, and an example sentence.";
  exampleText.hidden = true;
  exampleText.textContent = "";
  eightBall.setAttribute("aria-label", "Shake or tap the Magic 8-Ball to reveal today's word");
}

function renderRevealedState(entry, animateWord = false) {
  currentRevealedEntry = entry;
  ballWindow.classList.add("ball-window--active");
  windowContent.className = animateWord ? "window-word word-reveal" : "window-word";
  windowContent.textContent = entry.word;
  adjustBallRadiusForWord(entry.word);
  windowSub.hidden = true;

  stageHint.textContent = "Today’s word is locked in until midnight.";
  definitionCard.classList.remove("card--locked");
  posBadge.textContent = entry.pos || "word";
  phoneticText.textContent = entry.phonetic || "";
  lockStatus.textContent = "Revealed today";

  const supportsSpeech = "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
  speakAllBtn.hidden = !supportsSpeech;
  audioBar.hidden = !supportsSpeech;

  definitionText.textContent = entry.definition;
  if (entry.example) {
    exampleText.hidden = false;
    exampleText.textContent = `“${entry.example}”`;
  } else {
    exampleText.hidden = true;
    exampleText.textContent = "";
  }

  eightBall.setAttribute("aria-label", `Today's word is ${entry.word}.`);
}

function syncToCurrentDay() {
  const nowKey = getLocalDateKey();
  todayPill.textContent = formatReadableDate(new Date());

  if (nowKey !== activeDateKey) {
    activeDateKey = nowKey;
  }

  const saved = loadSavedState();
  if (saved.revealedDate === activeDateKey && saved.entry && saved.entry.word) {
    renderRevealedState(saved.entry, false);
  } else if (!isAnimating) {
    renderLockedState();
  }
}

function revealToday(withShake = true) {
  const nowKey = getLocalDateKey();
  activeDateKey = nowKey;
  const saved = loadSavedState();

  if (saved.revealedDate === nowKey && saved.entry && saved.entry.word) {
    renderRevealedState(saved.entry, false);
    return;
  }

  if (isAnimating) return;
  isAnimating = true;
  stopSpeech(true);

  const entry = getWordForDateKey(nowKey);

  if (withShake) {
    eightBall.classList.remove("is-shaking");
    void eightBall.offsetWidth;
    eightBall.classList.add("is-shaking");
    windowContent.className = "window-prompt";
    windowContent.textContent = "Consulting...";
    windowSub.textContent = "One moment";
    windowSub.hidden = false;

    window.setTimeout(() => {
      eightBall.classList.remove("is-shaking");
      saveRevealedState(nowKey, entry);
      renderRevealedState(entry, true);
      isAnimating = false;
    }, 680);
  } else {
    saveRevealedState(nowKey, entry);
    renderRevealedState(entry, false);
    isAnimating = false;
  }
}

function updateCountdown() {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  const diffMs = Math.max(0, midnight - now);

  if (diffMs < 1000 && getLocalDateKey(now) !== activeDateKey) {
    refreshVoicesList();
  syncToCurrentDay();
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  nextWordCountdown.textContent = `${hours}:${minutes}:${seconds}`;
}

eightBall.addEventListener("click", () => {
  revealToday(true);
});

speakAllBtn.addEventListener("click", () => {
  speakSequence(["word", "definition", "example"]);
});

audioChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const part = chip.dataset.speak;
    if (part) speakSequence([part]);
  });
});

let lastShakeAt = 0;
window.addEventListener("devicemotion", (event) => {
  const acc = event.accelerationIncludingGravity;
  if (!acc || acc.x == null || acc.y == null || acc.z == null) return;
  const magnitude = Math.hypot(acc.x, acc.y, acc.z);
  const now = Date.now();
  if (magnitude > 24 && now - lastShakeAt > 1200) {
    lastShakeAt = now;
    revealToday(true);
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    syncToCurrentDay();
    updateCountdown();
  } else {
    stopSpeech(true);
  }
});

window.addEventListener("pagehide", () => {
  stopSpeech(true);
});

syncToCurrentDay();
updateCountdown();
window.setInterval(updateCountdown, 1000);
window.setInterval(syncToCurrentDay, 15000);

/* ==========================================================================
   AI Word Fetch (Safe Fallback to Local Pool) + Student Login
   ========================================================================== */
// Paste your AI endpoint URL below (for example, your Supabase Edge Function URL)
// to load live AI-generated English words when available:
const AI_ENDPOINT = "https://ygueeoplvhgqixmtcrxl.supabase.co/functions/v1/generate-word";

function getConfiguredAiEndpoint() {
  if (typeof window !== "undefined" && typeof window.ORACLE8_AI_ENDPOINT === "string" && window.ORACLE8_AI_ENDPOINT.trim()) {
    return window.ORACLE8_AI_ENDPOINT.trim();
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const paramUrl = (params.get("ai") || "").trim();
    if (paramUrl && /^https?:\/\//i.test(paramUrl)) {
      return paramUrl;
    }
  } catch {}
  return typeof AI_ENDPOINT === "string" ? AI_ENDPOINT.trim() : "";
}

function normalizeAiWordPayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  const payload = raw.entry && typeof raw.entry === "object"
    ? raw.entry
    : (raw.data && typeof raw.data === "object" ? raw.data : raw);

  const word = String(payload.word || payload.term || "").trim();
  const definition = String(payload.definition || payload.meaning || "").trim();
  if (!word || !definition) return null;

  return {
    word,
    pos: String(payload.pos || payload.partOfSpeech || "word").trim(),
    phonetic: String(payload.phonetic || payload.ipa || "").trim(),
    definition,
    example: String(payload.example || payload.exampleSentence || "").trim(),
    isAi: true
  };
}
const SUPABASE_URL = "https://ygueeoplvhgqixmtcrxl.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_QRzSMMYjaQhfvZBJkg_ozw_EVfrUuMh";
const AUTH_STORAGE_KEY = "oracle8_simple_user_v1";

let supabaseClient = null;
let currentUser = null;
let authMode = "login";

const openLoginBtn = document.getElementById("openLoginBtn");
const loginModal = document.getElementById("loginModal");
const closeLoginModalBtn = document.getElementById("closeLoginModalBtn");
const tabLogInBtn = document.getElementById("tabLogInBtn");
const tabSignUpBtn = document.getElementById("tabSignUpBtn");
const loginForm = document.getElementById("loginForm");
const loginEmailInput = document.getElementById("loginEmailInput");
const loginPasswordInput = document.getElementById("loginPasswordInput");
const loginSubmitBtn = document.getElementById("loginSubmitBtn");
const loginMessage = document.getElementById("loginMessage");
const loginSignedOutView = document.getElementById("loginSignedOutView");
const loginSignedInView = document.getElementById("loginSignedInView");
const signedInUserLabel = document.getElementById("signedInUserLabel");
const logoutActionBtn = document.getElementById("logoutActionBtn");
const signedInMessage = document.getElementById("signedInMessage");

function syncUserFromSession(session) {
  const user = session?.user;
  if (user && user.email) {
    const metaUsername =
      user.user_metadata?.username ||
      user.user_metadata?.full_name ||
      user.email.split("@")[0];
    currentUser = {
      id: user.id,
      email: user.email,
      username: String(metaUsername).trim(),
      provider: "supabase"
    };
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(currentUser));
    } catch {}
    updateLoginUI();
  } else if (supabaseClient) {
    currentUser = null;
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {}
    updateLoginUI();
  }
}

function initSupabaseAuth() {
  try {
    const savedUser = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || "null");
    if (savedUser && savedUser.email) {
      currentUser = savedUser;
    }
  } catch {}

  try {
    if (
      window.supabase &&
      typeof window.supabase.createClient === "function" &&
      SUPABASE_URL &&
      SUPABASE_ANON_KEY
    ) {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });

      supabaseClient.auth.getSession().then(({ data }) => {
        if (data?.session) {
          syncUserFromSession(data.session);
        }
      }).catch(() => {});

      if (supabaseClient.auth && typeof supabaseClient.auth.onAuthStateChange === "function") {
        supabaseClient.auth.onAuthStateChange((_event, session) => {
          syncUserFromSession(session);
        });
      }
    }
  } catch {
    // Keep fallback if Supabase SDK isn't configured
  }

  updateLoginUI();
}

function getDisplayUsername(user) {
  if (!user) return "Guest";
  if (user.username && String(user.username).trim()) {
    return String(user.username).trim();
  }
  if (user.email && String(user.email).includes("@")) {
    return String(user.email).split("@")[0].trim() || "Guest";
  }
  return "Guest";
}

function updateLoginUI() {
  const usernamePill = document.getElementById("usernamePill");
  const headerLogoutBtn = document.getElementById("headerLogoutBtn");
  const isSignedIn = Boolean(currentUser && currentUser.email);
  const displayName = getDisplayUsername(currentUser);

  if (usernamePill) {
    usernamePill.textContent = displayName;
    usernamePill.title = isSignedIn ? `Signed in as ${currentUser.email}` : "Not signed in";
  }

  if (openLoginBtn) {
    openLoginBtn.textContent = "Log In";
    openLoginBtn.hidden = isSignedIn;
    openLoginBtn.classList.toggle("is-signed-in", isSignedIn);
  }

  if (headerLogoutBtn) {
    headerLogoutBtn.hidden = !isSignedIn;
  }

  if (loginSignedOutView) loginSignedOutView.hidden = isSignedIn;
  if (loginSignedInView) loginSignedInView.hidden = !isSignedIn;
  if (signedInUserLabel && isSignedIn) signedInUserLabel.textContent = `${displayName} (${currentUser.email})`;
}

async function performLogout() {
  if (supabaseClient) {
    try {
      await supabaseClient.auth.signOut();
    } catch {}
  }
  currentUser = null;
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {}
  updateLoginUI();
}

function openLoginModal() {
  if (!loginModal) return;
  loginModal.hidden = false;
  updateLoginUI();
}

function closeLoginModal() {
  if (!loginModal) return;
  loginModal.hidden = true;
}

function setAuthTab(mode) {
  authMode = mode;
  const isLogin = mode === "login";
  if (tabLogInBtn) {
    tabLogInBtn.classList.toggle("is-active", isLogin);
    tabLogInBtn.setAttribute("aria-selected", String(isLogin));
  }
  if (tabSignUpBtn) {
    tabSignUpBtn.classList.toggle("is-active", !isLogin);
    tabSignUpBtn.setAttribute("aria-selected", String(!isLogin));
  }
  if (loginSubmitBtn) {
    loginSubmitBtn.textContent = isLogin ? "Log In" : "Create Account";
  }
  if (loginMessage) {
    loginMessage.hidden = true;
    loginMessage.textContent = "";
  }
}

async function fetchDailyWordWithAi(dateKey) {
  const fallback = getWordForDateKey(dateKey);
  const endpoint = getConfiguredAiEndpoint();
  if (!endpoint) {
    return { ...fallback, isAi: false };
  }

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 6500);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dateKey, mode: "daily" }),
      signal: controller.signal
    });
    window.clearTimeout(timeoutId);
    if (!res.ok) return { ...fallback, isAi: false };
    const data = await res.json();
    const normalized = normalizeAiWordPayload(data);
    if (normalized) {
      return normalized;
    }
  } catch {
    // Seamless fallback to local pool
  }
  return { ...fallback, isAi: false };
}

// Override revealToday cleanly so AI is tried when configured, with instant fallback to WORD_POOL
revealToday = async function revealTodayWithAi(withShake = true) {
  try {
    const nowKey = getLocalDateKey();
    activeDateKey = nowKey;
    const saved = loadSavedState();

    if (saved.revealedDate === nowKey && saved.entry && saved.entry.word) {
      renderRevealedState(saved.entry, false);
      return;
    }

    if (isAnimating) return;
    isAnimating = true;
    stopSpeech(true);

    if (withShake) {
      eightBall.classList.remove("is-shaking");
      void eightBall.offsetWidth;
      eightBall.classList.add("is-shaking");
      windowContent.className = "window-prompt";
      windowContent.textContent = getConfiguredAiEndpoint() ? "Consulting AI..." : "Consulting...";
      windowSub.textContent = "One moment";
      windowSub.hidden = false;

      const [entry] = await Promise.all([
        fetchDailyWordWithAi(nowKey),
        new Promise((resolve) => window.setTimeout(resolve, 680))
      ]);

      eightBall.classList.remove("is-shaking");
      saveRevealedState(nowKey, entry);
      renderRevealedState(entry, true);
      isAnimating = false;
    } else {
      const entry = await fetchDailyWordWithAi(nowKey);
      saveRevealedState(nowKey, entry);
      renderRevealedState(entry, false);
      isAnimating = false;
    }
  } catch {
    isAnimating = false;
    const nowKey = getLocalDateKey();
    const fallback = getWordForDateKey(nowKey);
    saveRevealedState(nowKey, fallback);
    renderRevealedState(fallback, false);
  }
};

if (openLoginBtn) {
  openLoginBtn.addEventListener("click", openLoginModal);
}
if (closeLoginModalBtn) {
  closeLoginModalBtn.addEventListener("click", closeLoginModal);
}
if (loginModal) {
  loginModal.addEventListener("click", (e) => {
    if (e.target === loginModal) closeLoginModal();
  });
}
if (tabLogInBtn) {
  tabLogInBtn.addEventListener("click", () => setAuthTab("login"));
}
if (tabSignUpBtn) {
  tabSignUpBtn.addEventListener("click", () => setAuthTab("signup"));
}
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = (loginEmailInput?.value || "").trim();
    const password = loginPasswordInput?.value || "";
    if (!email || !email.includes("@")) {
      if (loginMessage) {
        loginMessage.hidden = false;
        loginMessage.textContent = "Please enter a valid email address.";
      }
      return;
    }
    if (password.length < 6) {
      if (loginMessage) {
        loginMessage.hidden = false;
        loginMessage.textContent = "Password must be at least 6 characters.";
      }
      return;
    }

    if (!supabaseClient && (!SUPABASE_URL || !SUPABASE_ANON_KEY)) {
      if (loginMessage) {
        loginMessage.hidden = false;
        loginMessage.textContent = "Supabase is not configured yet. Add SUPABASE_URL and SUPABASE_ANON_KEY in app.js.";
      }
      return;
    }

    if (supabaseClient) {
      try {
        const res = authMode === "signup"
          ? await supabaseClient.auth.signUp({
              email,
              password,
              options: {
                data: { username: email.split("@")[0] }
              }
            })
          : await supabaseClient.auth.signInWithPassword({ email, password });

        if (res.error) {
          if (loginMessage) {
            loginMessage.hidden = false;
            loginMessage.textContent = res.error.message;
          }
          return;
        }

        if (res.data?.session) {
          syncUserFromSession(res.data.session);
        } else if (authMode === "signup") {
          if (loginMessage) {
            loginMessage.hidden = false;
            loginMessage.textContent = "Account created! Check your email to confirm if email confirmation is enabled.";
          }
          return;
        }

        if (signedInMessage) {
          signedInMessage.hidden = false;
          signedInMessage.textContent = authMode === "signup" ? "Account ready." : "Logged in with Supabase.";
        }
        return;
      } catch (err) {
        if (loginMessage) {
          loginMessage.hidden = false;
          loginMessage.textContent = err instanceof Error ? err.message : "Could not connect to Supabase.";
        }
        return;
      }
    }
  });
}

if (logoutActionBtn) {
  logoutActionBtn.addEventListener("click", performLogout);
}

const headerLogoutBtnEl = document.getElementById("headerLogoutBtn");
if (headerLogoutBtnEl) {
  headerLogoutBtnEl.addEventListener("click", performLogout);
}

initSupabaseAuth();


const CUSTOM_DICT_KEY = "oracle8_student_custom_dictionary_v1";
const saveTodayToDictBtn = document.getElementById("saveTodayToDictBtn");

function getEntryToSave() {
  if (currentRevealedEntry && currentRevealedEntry.word) {
    return currentRevealedEntry;
  }
  const domWord = (windowContent?.textContent || "").trim();
  const domDef = (definitionText?.textContent || "").trim();
  if (domWord && domWord !== "Shake / Tap" && domWord !== "Consulting..." && domDef) {
    return {
      word: domWord,
      pos: (posBadge?.textContent || "word").trim(),
      phonetic: (phoneticText?.textContent || "").trim(),
      definition: domDef,
      example: (exampleText?.textContent || "").replace(/^[“"]|[”"]$/g, "").trim()
    };
  }
  return null;
}

function isWordAlreadyInCustomDict(word) {
  if (!word) return false;
  try {
    const list = JSON.parse(localStorage.getItem(CUSTOM_DICT_KEY) || "[]");
    if (!Array.isArray(list)) return false;
    return list.some((item) => String(item.word || "").trim().toLowerCase() === word.trim().toLowerCase());
  } catch {
    return false;
  }
}

function syncSaveTodayButtonState() {
  if (!saveTodayToDictBtn) return;
  const entry = getEntryToSave();
  if (!entry || !entry.word) {
    saveTodayToDictBtn.hidden = true;
    return;
  }
  saveTodayToDictBtn.hidden = false;
  const already = isWordAlreadyInCustomDict(entry.word);
  saveTodayToDictBtn.textContent = already ? "Saved" : "Save";
  saveTodayToDictBtn.classList.toggle("is-saved", already);
}

window.addEventListener("storage", (e) => {
  if (!e || !e.key || e.key === CUSTOM_DICT_KEY) {
    syncSaveTodayButtonState();
  }
});

window.addEventListener("oracle8:dict-updated", () => {
  syncSaveTodayButtonState();
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    syncSaveTodayButtonState();
  }
});

const _origRenderLockedState = renderLockedState;
renderLockedState = function () {
  _origRenderLockedState();
  syncSaveTodayButtonState();
};

const _origRenderRevealedState = renderRevealedState;
renderRevealedState = function (entry, animateWord = false) {
  _origRenderRevealedState(entry, animateWord);
  syncSaveTodayButtonState();
};

if (saveTodayToDictBtn) {
  saveTodayToDictBtn.addEventListener("click", async () => {
    const targetEntry = getEntryToSave();
    if (!targetEntry || !targetEntry.word) {
      setAudioStatus("Reveal today's word first before saving.");
      return;
    }

    try {
      const raw = JSON.parse(localStorage.getItem(CUSTOM_DICT_KEY) || "[]");
      const list = Array.isArray(raw) ? raw : [];
      const exists = list.some(
        (item) => String(item.word || "").trim().toLowerCase() === targetEntry.word.trim().toLowerCase()
      );

      if (!exists) {
        const nowLabel = new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" });
        const newEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          word: targetEntry.word,
          pos: targetEntry.pos || "word",
          definition: targetEntry.definition || "",
          example: targetEntry.example || "",
          notes: targetEntry.phonetic ? `Pronunciation: ${targetEntry.phonetic}` : "Added from Oracle 8",
          updatedLabel: nowLabel
        };
        localStorage.setItem(CUSTOM_DICT_KEY, JSON.stringify([newEntry, ...list]));
      }

      if (supabaseClient && currentUser && currentUser.id) {
        try {
          await supabaseClient.from("user_vocabulary").upsert(
            {
              user_id: currentUser.id,
              word: targetEntry.word,
              pos: targetEntry.pos || "word",
              definition: targetEntry.definition || "",
              example: targetEntry.example || ""
            },
            { onConflict: "user_id,word" }
          );
        } catch {}
      }

      syncSaveTodayButtonState();
      setAudioStatus(
        exists
          ? `"${targetEntry.word}" is already in My Dictionary.`
          : `Saved "${targetEntry.word}" to My Dictionary.`
      );
    } catch {
      setAudioStatus("Could not save to My Dictionary. Check browser storage permissions.");
    }
  });
}

syncSaveTodayButtonState();


/* ==========================================================================
   CEFR Level Filter (A1 - C2) with Fallback Pool + AI Payload Support
   ========================================================================== */
const CEFR_STORAGE_KEY = "oracle8_cefr_level_v1";
const CEFR_DAILY_MAP_KEY = "oracle8_cefr_daily_v1";

const CEFR_FALLBACK_WORDS = {
  A1: [
    { word: "Helpful", pos: "adjective", phonetic: "/ˈhelp.fəl/", definition: "Willing to give help or useful to others.", example: "Thank you for being so helpful with the directions." },
    { word: "Habit", pos: "noun", phonetic: "/ˈhæb.ɪt/", definition: "Something you do regularly, often without thinking about it.", example: "Reading ten pages every night is a good habit." },
    { word: "Borrow", pos: "verb", phonetic: "/ˈbɒr.oʊ/", definition: "To take and use something that belongs to someone else and return it later.", example: "Can I borrow your pen for a minute?" },
    { word: "Quiet", pos: "adjective", phonetic: "/ˈkwaɪ.ət/", definition: "Making very little or no noise.", example: "The library is quiet in the morning." }
  ],
  A2: [
    { word: "Reliable", pos: "adjective", phonetic: "/rɪˈlaɪ.ə.bəl/", definition: "Able to be trusted to do what is right or needed.", example: "She is a reliable teammate who always finishes on time." },
    { word: "Schedule", pos: "noun", phonetic: "/ˈʃed.juːl/", definition: "A plan of things to be done and the times they will happen.", example: "Let me check my schedule before we book the meeting." },
    { word: "Improve", pos: "verb", phonetic: "/ɪmˈpruːv/", definition: "To become better or make something better.", example: "Listening to English podcasts helps improve your vocabulary." },
    { word: "Notice", pos: "verb", phonetic: "/ˈnoʊ.tɪs/", definition: "To see, hear, or become aware of something.", example: "Did you notice the new sign near the station?" }
  ],
  B1: [
    { word: "Resilient", pos: "adjective", phonetic: "/rɪˈzɪl.i.ənt/", definition: "Able to withstand or recover quickly from difficult conditions.", example: "Small coastal towns often prove remarkably resilient after rough weather." },
    { word: "Pragmatic", pos: "adjective", phonetic: "/præɡˈmæt.ɪk/", definition: "Dealing with things sensibly and realistically in a practical way.", example: "They took a pragmatic approach and started with the simplest fix first." },
    { word: "Candor", pos: "noun", phonetic: "/ˈkæn.dər/", definition: "The quality of being open, sincere, and honest in expression.", example: "I appreciated her candor when discussing how we could improve the project." },
    { word: "Lucid", pos: "adjective", phonetic: "/ˈluː.sɪd/", definition: "Expressed clearly; easy to understand.", example: "Her explanation of the rule was concise and lucid." }
  ],
  B2: [
    { word: "Equanimity", pos: "noun", phonetic: "/ˌiː.kwəˈnɪm.ə.ti/", definition: "Mental calmness, composure, and evenness of temper, especially in a difficult situation.", example: "She faced the sudden delay with remarkable equanimity." },
    { word: "Sanguine", pos: "adjective", phonetic: "/ˈsæŋ.ɡwɪn/", definition: "Optimistic or positive, especially in an apparently bad or difficult situation.", example: "Despite the rainy forecast, he remained sanguine about the weekend hike." },
    { word: "Meticulous", pos: "adjective", phonetic: "/məˈtɪk.jə.ləs/", definition: "Showing great attention to detail; very careful and precise.", example: "He kept meticulous notes on every pronunciation rule he practiced." },
    { word: "Fortitude", pos: "noun", phonetic: "/ˈfɔː.tɪ.tjuːd/", definition: "Courage and endurance in pain or adversity.", example: "Completing the long climb required quiet fortitude." }
  ],
  C1: [
    { word: "Ephemeral", pos: "adjective", phonetic: "/ɪˈfem.ər.əl/", definition: "Lasting for a very short time.", example: "Morning mist over the valley is beautiful but ephemeral." },
    { word: "Ubiquitous", pos: "adjective", phonetic: "/juːˈbɪk.wɪ.təs/", definition: "Present, appearing, or found everywhere.", example: "Pocket-sized maps have become ubiquitous among travelers." },
    { word: "Serendipity", pos: "noun", phonetic: "/ˌser.ənˈdɪp.ə.ti/", definition: "The occurrence of events by chance in a happy or beneficial way.", example: "Finding that quiet bookshop was pure serendipity." },
    { word: "Luminous", pos: "adjective", phonetic: "/ˈluː.mɪ.nəs/", definition: "Full of or shedding light; bright or shining, especially in the dark.", example: "A luminous crescent moon hung above the quiet harbor." }
  ],
  C2: [
    { word: "Perspicacious", pos: "adjective", phonetic: "/ˌpɜː.spɪˈkeɪ.ʃəs/", definition: "Having a ready insight into and understanding of things.", example: "Her perspicacious reading of the contract prevented a costly dispute." },
    { word: "Magnanimous", pos: "adjective", phonetic: "/mæɡˈnæn.ɪ.məs/", definition: "Generous or forgiving, especially toward a rival or someone less powerful.", example: "The winning team was magnanimous in praising their opponents." },
    { word: "Ebullient", pos: "adjective", phonetic: "/ɪˈbʊl.i.ənt/", definition: "Cheerful and full of energy.", example: "An ebullient crowd gathered outside the theater after the premiere." },
    { word: "Inscrutable", pos: "adjective", phonetic: "/ɪnˈskruː.tə.bəl/", definition: "Impossible to understand or interpret; mysterious.", example: "He kept an inscrutable expression throughout the negotiation." }
  ]
};

const cefrButtons = document.querySelectorAll(".cefr-pill-btn");
const cardMetaLeft = document.querySelector(".card-meta-left");

let cefrCardTag = document.getElementById("cefrCardTag");
if (!cefrCardTag && cardMetaLeft) {
  cefrCardTag = document.createElement("span");
  cefrCardTag.id = "cefrCardTag";
  cefrCardTag.className = "cefr-card-tag";
  cardMetaLeft.insertBefore(cefrCardTag, phoneticText);
}

function loadSelectedCefr() {
  try {
    const saved = localStorage.getItem(CEFR_STORAGE_KEY);
    if (saved && CEFR_FALLBACK_WORDS[saved]) return saved;
  } catch {}
  return "B2";
}

let activeCefrLevel = loadSelectedCefr();

function saveSelectedCefr(level) {
  try {
    localStorage.setItem(CEFR_STORAGE_KEY, level);
  } catch {}
}

function getCefrDailyRecord(dateKey, level) {
  try {
    const map = JSON.parse(localStorage.getItem(CEFR_DAILY_MAP_KEY) || "{}");
    return map[`${dateKey}::${level}`] || null;
  } catch {
    return null;
  }
}

function saveCefrDailyRecord(dateKey, level, entry) {
  try {
    const map = JSON.parse(localStorage.getItem(CEFR_DAILY_MAP_KEY) || "{}");
    map[`${dateKey}::${level}`] = entry;
    localStorage.setItem(CEFR_DAILY_MAP_KEY, JSON.stringify(map));
  } catch {}
}

function getFallbackWordForCefr(dateKey, level) {
  const list = CEFR_FALLBACK_WORDS[level] || WORD_POOL;
  const idx = hashDateKey(`${dateKey}::${level}`) % list.length;
  return { ...list[idx], cefrLevel: level, isAi: false };
}

function syncCefrButtonsUI() {
  cefrButtons.forEach((btn) => {
    const isMatch = btn.dataset.cefr === activeCefrLevel;
    btn.classList.toggle("is-active", isMatch);
    btn.setAttribute("aria-pressed", String(isMatch));
  });
  if (cefrCardTag) {
    cefrCardTag.textContent = `CEFR ${activeCefrLevel}`;
  }
}

const _origFetchAiWithCefr = fetchDailyWordWithAi;
fetchDailyWordWithAi = async function (dateKey) {
  const fallback = getFallbackWordForCefr(dateKey, activeCefrLevel);
  const endpoint = getConfiguredAiEndpoint();
  if (!endpoint) {
    return fallback;
  }

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 6500);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dateKey, mode: "daily", cefrLevel: activeCefrLevel }),
      signal: controller.signal
    });
    window.clearTimeout(timeoutId);
    if (!res.ok) return fallback;
    const data = await res.json();
    const normalized = normalizeAiWordPayload(data);
    if (normalized) {
      return { ...normalized, cefrLevel: activeCefrLevel, isAi: true };
    }
  } catch {}
  return fallback;
};

const _origSyncDayCefr = syncToCurrentDay;
syncToCurrentDay = function () {
  const nowKey = getLocalDateKey();
  activeDateKey = nowKey;
  todayPill.textContent = formatReadableDate(new Date());
  syncCefrButtonsUI();

  const existingForLevel = getCefrDailyRecord(nowKey, activeCefrLevel);
  if (existingForLevel && existingForLevel.word) {
    renderRevealedState(existingForLevel, false);
  } else if (!isAnimating) {
    renderLockedState();
  }
};

revealToday = async function revealTodayWithCefr(withShake = true) {
  try {
    const nowKey = getLocalDateKey();
    activeDateKey = nowKey;
    const existingForLevel = getCefrDailyRecord(nowKey, activeCefrLevel);

    if (existingForLevel && existingForLevel.word) {
      renderRevealedState(existingForLevel, false);
      return;
    }

    if (isAnimating) return;
    isAnimating = true;
    stopSpeech(true);

    if (withShake) {
      eightBall.classList.remove("is-shaking");
      void eightBall.offsetWidth;
      eightBall.classList.add("is-shaking");
      windowContent.className = "window-prompt";
      windowContent.textContent = getConfiguredAiEndpoint() ? `AI (${activeCefrLevel})...` : `Level ${activeCefrLevel}`;
      windowSub.textContent = "One moment";
      windowSub.hidden = false;

      const [entry] = await Promise.all([
        fetchDailyWordWithAi(nowKey),
        new Promise((resolve) => window.setTimeout(resolve, 680))
      ]);

      eightBall.classList.remove("is-shaking");
      saveCefrDailyRecord(nowKey, activeCefrLevel, entry);
      saveRevealedState(nowKey, entry);
      renderRevealedState(entry, true);
      isAnimating = false;
    } else {
      const entry = await fetchDailyWordWithAi(nowKey);
      saveCefrDailyRecord(nowKey, activeCefrLevel, entry);
      saveRevealedState(nowKey, entry);
      renderRevealedState(entry, false);
      isAnimating = false;
    }
  } catch {
    isAnimating = false;
    const nowKey = getLocalDateKey();
    const fallback = getFallbackWordForCefr(nowKey, activeCefrLevel);
    saveCefrDailyRecord(nowKey, activeCefrLevel, fallback);
    saveRevealedState(nowKey, fallback);
    renderRevealedState(fallback, false);
  }
};

cefrButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const chosen = btn.dataset.cefr;
    if (!chosen || !CEFR_FALLBACK_WORDS[chosen]) return;
    if (chosen === activeCefrLevel) return;
    activeCefrLevel = chosen;
    saveSelectedCefr(activeCefrLevel);
    syncCefrButtonsUI();
    stopSpeech(true);
    syncToCurrentDay();
  });
});

syncCefrButtonsUI();
syncToCurrentDay();


function adjustBallRadiusForWord(wordText = "") {
  if (!eightBall) return;
  const clean = String(wordText || "").trim();
  if (!clean) {
    eightBall.style.width = "";
    eightBall.style.maxWidth = "";
    if (windowContent) {
      windowContent.classList.remove("window-word--long", "window-word--very-long");
    }
    return;
  }

  const len = clean.length;
  // Base radius/width is wider (~268px-336px via CSS); expand smoothly for longer words
  let extraPx = 0;
  if (len >= 13) {
    extraPx = 56;
  } else if (len >= 10) {
    extraPx = 36;
  } else if (len >= 8) {
    extraPx = 18;
  }

  if (extraPx > 0) {
    eightBall.style.width = `clamp(${268 + extraPx}px, ${Math.min(82, 70 + Math.round(extraPx / 4))}vw, ${336 + extraPx}px)`;
    eightBall.style.maxWidth = `${336 + extraPx}px`;
  } else {
    eightBall.style.width = "";
    eightBall.style.maxWidth = "";
  }

  if (windowContent) {
    windowContent.classList.toggle("window-word--long", len >= 9 && len < 13);
    windowContent.classList.toggle("window-word--very-long", len >= 13);
  }
}
