const DICT_STORAGE_KEY = "oracle8_student_custom_dictionary_v1";
const DICT_NAME_PREFIX = "ORACLE8_DICT_V1:";

const wordForm = document.getElementById("wordForm");
const formHeading = document.getElementById("formHeading");
const wordInput = document.getElementById("wordInput");
const posInput = document.getElementById("posInput");
const definitionInput = document.getElementById("definitionInput");
const exampleInput = document.getElementById("exampleInput");
const notesInput = document.getElementById("notesInput");
const saveWordBtn = document.getElementById("saveWordBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const exportTxtBtn = document.getElementById("exportTxtBtn");
const dictStatus = document.getElementById("dictStatus");
const wordCountBadge = document.getElementById("wordCountBadge");
const searchInput = document.getElementById("searchInput");
const emptyMessage = document.getElementById("emptyMessage");
const entriesList = document.getElementById("entriesList");

let editingId = null;
let memoryEntries = [];
let storageMode = "localStorage";

function readWindowNameEntries() {
  try {
    if (typeof window.name === "string" && window.name.startsWith(DICT_NAME_PREFIX)) {
      const parsed = JSON.parse(window.name.slice(DICT_NAME_PREFIX.length));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {}
  return [];
}

function writeWindowNameEntries(entries) {
  try {
    window.name = DICT_NAME_PREFIX + JSON.stringify(entries);
    return true;
  } catch {
    return false;
  }
}

function loadEntries() {
  try {
    const raw = JSON.parse(localStorage.getItem(DICT_STORAGE_KEY) || "null");
    if (Array.isArray(raw)) {
      memoryEntries = raw;
      storageMode = "localStorage";
      return raw;
    }
  } catch {}

  const winEntries = readWindowNameEntries();
  if (winEntries.length > 0 || (typeof window.name === "string" && window.name.startsWith(DICT_NAME_PREFIX))) {
    memoryEntries = winEntries;
    storageMode = "session";
    return winEntries;
  }

  return memoryEntries;
}

function saveEntries(entries) {
  memoryEntries = Array.isArray(entries) ? entries : [];
  let savedLocal = false;
  try {
    localStorage.setItem(DICT_STORAGE_KEY, JSON.stringify(memoryEntries));
    savedLocal = true;
    storageMode = "localStorage";
  } catch {
    savedLocal = false;
  }

  const savedWin = writeWindowNameEntries(memoryEntries);
  if (!savedLocal && savedWin) {
    storageMode = "session";
  } else if (!savedLocal && !savedWin) {
    storageMode = "memory";
  }
  return { savedLocal, savedWin };
}

function showStatus(msg) {
  if (!dictStatus) return;
  dictStatus.textContent = msg;
  dictStatus.hidden = !msg;
}

let cachedDictVoices = [];
let dictPauseTimer = null;

function refreshDictVoices() {
  if (!("speechSynthesis" in window)) return [];
  try {
    const list = window.speechSynthesis.getVoices();
    if (Array.isArray(list) && list.length) {
      cachedDictVoices = list;
    }
  } catch {}
  return cachedDictVoices;
}

if ("speechSynthesis" in window) {
  refreshDictVoices();
  try {
    window.speechSynthesis.addEventListener("voiceschanged", refreshDictVoices);
  } catch {}
}

function pickEnglishVoice() {
  const voices = refreshDictVoices();
  if (!voices.length) return null;
  const preferred = [
    (v) => /^en-US$/i.test(v.lang) && /natural|neural|samantha|alex|daniel|google|premium|enhanced/i.test(v.name),
    (v) => /^en-US$/i.test(v.lang),
    (v) => /^en-GB$/i.test(v.lang),
    (v) => /^en[-_]/i.test(v.lang)
  ];
  for (const matcher of preferred) {
    const found = voices.find(matcher);
    if (found) return found;
  }
  return voices[0] || null;
}

function stopDictSpeech() {
  if (dictPauseTimer) {
    window.clearTimeout(dictPauseTimer);
    dictPauseTimer = null;
  }
  if ("speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
}

function speakSegmentsSequentially(segments, rate = 0.96, pauseMs = 900) {
  stopDictSpeech();
  if (!("speechSynthesis" in window) || !Array.isArray(segments) || !segments.length) return;
  const cleanSegments = segments.map((s) => String(s || "").trim()).filter(Boolean);
  if (!cleanSegments.length) return;

  const voice = pickEnglishVoice();
  let idx = 0;

  const speakNext = () => {
    if (idx >= cleanSegments.length) return;
    const text = cleanSegments[idx];
    idx += 1;
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = voice?.lang || "en-US";
      if (voice) utter.voice = voice;
      utter.rate = rate;
      utter.pitch = 1.0;
      utter.onend = () => {
        if (idx < cleanSegments.length) {
          dictPauseTimer = window.setTimeout(speakNext, pauseMs);
        }
      };
      utter.onerror = () => {
        if (idx < cleanSegments.length) {
          dictPauseTimer = window.setTimeout(speakNext, pauseMs);
        }
      };
      window.speechSynthesis.speak(utter);
    } catch {}
  };

  speakNext();
}

function speakWordText(word, example = "") {
  const parts = [];
  if (word) parts.push(word);
  if (example) parts.push(example);
  speakSegmentsSequentially(parts, 0.96, 950);
}

function resetForm() {
  editingId = null;
  if (formHeading) formHeading.textContent = "Add a New Word";
  if (saveWordBtn) saveWordBtn.textContent = "Save Word";
  if (cancelEditBtn) cancelEditBtn.hidden = true;
  if (wordForm) wordForm.reset();
}

function renderEntries() {
  const allEntries = loadEntries();
  const q = (searchInput?.value || "").trim().toLowerCase();

  const filtered = q
    ? allEntries.filter((item) => {
        const hay = [
          item.word,
          item.pos,
          item.definition,
          item.example,
          item.notes
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
    : allEntries;

  if (wordCountBadge) {
    const count = allEntries.length;
    wordCountBadge.textContent = `${count} ${count === 1 ? "WORD" : "WORDS"}`;
  }

  if (exportTxtBtn) {
    exportTxtBtn.disabled = allEntries.length === 0;
  }

  if (!entriesList) return;
  entriesList.innerHTML = "";

  if (filtered.length === 0) {
    if (emptyMessage) {
      emptyMessage.hidden = false;
      emptyMessage.textContent = q
        ? `No saved words match "${searchInput.value.trim()}".`
        : "Your personal dictionary is empty. Add your first English word above to start building your list.";
    }
    return;
  }

  if (emptyMessage) emptyMessage.hidden = true;

  filtered.forEach((item) => {
    const card = document.createElement("article");
    card.className = "dict-entry-card";

    const top = document.createElement("div");
    top.className = "dict-entry-top";

    const titleWrap = document.createElement("div");
    titleWrap.className = "dict-entry-title-wrap";

    const wordEl = document.createElement("h3");
    wordEl.className = "dict-entry-word";
    wordEl.textContent = item.word;

    const posEl = document.createElement("span");
    posEl.className = "dict-pos-tag";
    posEl.textContent = item.pos || "word";

    titleWrap.appendChild(wordEl);
    titleWrap.appendChild(posEl);

    const dateEl = document.createElement("span");
    dateEl.className = "dict-entry-date";
    dateEl.textContent = item.updatedLabel || "";

    top.appendChild(titleWrap);
    top.appendChild(dateEl);

    const defEl = document.createElement("p");
    defEl.className = "dict-entry-def";
    defEl.textContent = item.definition;

    card.appendChild(top);
    card.appendChild(defEl);

    if (item.example) {
      const exEl = document.createElement("blockquote");
      exEl.className = "dict-entry-example";
      exEl.textContent = `“${item.example}”`;
      card.appendChild(exEl);
    }

    if (item.notes) {
      const notesEl = document.createElement("p");
      notesEl.className = "dict-entry-notes";
      notesEl.textContent = `Note: ${item.notes}`;
      card.appendChild(notesEl);
    }

    const actions = document.createElement("div");
    actions.className = "dict-entry-actions";

    if ("speechSynthesis" in window) {
      const listenBtn = document.createElement("button");
      listenBtn.type = "button";
      listenBtn.className = "dict-mini-btn";
      listenBtn.textContent = "Listen";
      listenBtn.addEventListener("click", () => {
        speakWordText(item.word, item.example || "");
      });
      actions.appendChild(listenBtn);
    }

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "dict-mini-btn";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => {
      editingId = item.id;
      if (formHeading) formHeading.textContent = "Edit Word";
      if (saveWordBtn) saveWordBtn.textContent = "Update Word";
      if (cancelEditBtn) cancelEditBtn.hidden = false;
      if (wordInput) wordInput.value = item.word || "";
      if (posInput) posInput.value = item.pos || "noun";
      if (definitionInput) definitionInput.value = item.definition || "";
      if (exampleInput) exampleInput.value = item.example || "";
      if (notesInput) notesInput.value = item.notes || "";
      wordInput?.focus();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "dict-mini-btn dict-mini-btn--danger";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", () => {
      const next = loadEntries().filter((entry) => entry.id !== item.id);
      saveEntries(next);
      if (editingId === item.id) resetForm();
      renderEntries();
      showStatus("Word removed from your dictionary.");
      try {
        window.dispatchEvent(new Event("oracle8:dict-updated"));
      } catch {}
    });

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    card.appendChild(actions);

    entriesList.appendChild(card);
  });
}

if (wordForm) {
  wordForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const word = (wordInput?.value || "").trim();
    const pos = (posInput?.value || "noun").trim();
    const definition = (definitionInput?.value || "").trim();
    const example = (exampleInput?.value || "").trim();
    const notes = (notesInput?.value || "").trim();

    if (!word) {
      showStatus("Please enter an English word.");
      wordInput?.focus();
      return;
    }
    if (!definition) {
      showStatus("Please enter a definition or meaning.");
      definitionInput?.focus();
      return;
    }

    const entries = loadEntries();
    const nowLabel = new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" });

    if (editingId) {
      const updated = entries.map((item) =>
        item.id === editingId
          ? { ...item, word, pos, definition, example, notes, updatedLabel: nowLabel }
          : item
      );
      const res = saveEntries(updated);
      showStatus(
        res.savedLocal
          ? `Updated "${word}".`
          : `Updated "${word}" (temporary browser storage).`
      );
    } else {
      const newItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        word,
        pos,
        definition,
        example,
        notes,
        updatedLabel: nowLabel
      };
      const res = saveEntries([newItem, ...entries]);
      showStatus(
        res.savedLocal
          ? `Added "${word}" to your dictionary.`
          : `Added "${word}" (temporary storage — localStorage is blocked in this browser mode).`
      );
    }

    resetForm();
    renderEntries();
  });
}

if (cancelEditBtn) {
  cancelEditBtn.addEventListener("click", () => {
    resetForm();
    showStatus("");
  });
}

if (searchInput) {
  searchInput.addEventListener("input", renderEntries);
}

if (exportTxtBtn) {
  exportTxtBtn.addEventListener("click", () => {
    const entries = loadEntries();
    if (!entries.length) return;
    const lines = entries.map((item) => {
      const parts = [
        `${item.word} (${item.pos || "word"})`,
        `Meaning: ${item.definition}`
      ];
      if (item.example) parts.push(`Example: "${item.example}"`);
      if (item.notes) parts.push(`Note: ${item.notes}`);
      return parts.join("\n");
    });
    const blob = new Blob([lines.join("\n\n---\n\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "my-oracle8-dictionary.txt";
    a.click();
    URL.revokeObjectURL(url);
  });
}

// Sync username label on dictionary page if user is signed in
try {
  const dictUserPill = document.getElementById("dictUsernamePill");
  const savedAuth = JSON.parse(localStorage.getItem("oracle8_simple_user_v1") || "null");
  if (dictUserPill && savedAuth?.email) {
    dictUserPill.textContent = savedAuth.username || savedAuth.email.split("@")[0] || "Guest";
  }
} catch {}

renderEntries();
