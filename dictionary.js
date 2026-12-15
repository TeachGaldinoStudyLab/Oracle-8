const DICT_STORAGE_KEY = "oracle8_student_custom_dictionary_v1";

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

function loadEntries() {
  try {
    const raw = JSON.parse(localStorage.getItem(DICT_STORAGE_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveEntries(entries) {
  try {
    localStorage.setItem(DICT_STORAGE_KEY, JSON.stringify(entries));
  } catch {}
}

function showStatus(msg) {
  if (!dictStatus) return;
  if (!msg) {
    dictStatus.hidden = true;
    dictStatus.textContent = "";
    return;
  }
  dictStatus.hidden = false;
  dictStatus.textContent = msg;
}

function resetForm() {
  editingId = null;
  if (formHeading) formHeading.textContent = "Add a New Word";
  if (saveWordBtn) saveWordBtn.textContent = "Save Word";
  if (cancelEditBtn) cancelEditBtn.hidden = true;
  if (wordForm) wordForm.reset();
}

function speakWordText(text) {
  if (!text || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = 0.94;
    window.speechSynthesis.speak(u);
  } catch {}
}

function renderEntries() {
  const query = (searchInput?.value || "").trim().toLowerCase();
  const entries = loadEntries();
  const filtered = query
    ? entries.filter((item) =>
        [item.word, item.pos, item.definition, item.example, item.notes]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(query))
      )
    : entries;

  if (wordCountBadge) {
    wordCountBadge.textContent = `${entries.length} ${entries.length === 1 ? "word" : "words"}`;
  }
  if (exportTxtBtn) {
    exportTxtBtn.hidden = entries.length === 0;
  }

  if (!entriesList || !emptyMessage) return;
  entriesList.innerHTML = "";

  if (!filtered.length) {
    emptyMessage.hidden = false;
    emptyMessage.textContent = query
      ? "No matching words found in your dictionary."
      : "Your personal dictionary is empty. Add your first English word above to start building your list.";
    return;
  }

  emptyMessage.hidden = true;

  filtered.forEach((item) => {
    const card = document.createElement("article");
    card.className = "dict-entry";

    const top = document.createElement("div");
    top.className = "dict-entry-top";

    const titleWrap = document.createElement("div");
    titleWrap.className = "dict-entry-title-wrap";

    const wordEl = document.createElement("span");
    wordEl.className = "dict-entry-word";
    wordEl.textContent = item.word;

    const posEl = document.createElement("span");
    posEl.className = "dict-entry-pos";
    posEl.textContent = item.pos || "word";

    titleWrap.appendChild(wordEl);
    titleWrap.appendChild(posEl);

    const dateEl = document.createElement("span");
    dateEl.className = "lock-status";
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
        const spoken = item.example ? `${item.word}. ${item.example}` : item.word;
        speakWordText(spoken);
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
      saveEntries(updated);
      showStatus(`Updated "${word}".`);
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
      saveEntries([newItem, ...entries]);
      showStatus(`Added "${word}" to your dictionary.`);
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
      return parts.join("
");
    });
    const blob = new Blob([lines.join("

---

")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "my-oracle8-dictionary.txt";
    a.click();
    URL.revokeObjectURL(url);
  });
}

renderEntries();
