const CUSTOM_DICT_KEY = "oracle8_student_custom_dictionary_v1";

const FALLBACK_QUIZ_WORDS = [
  { word: "Equanimity", pos: "noun", definition: "Mental calmness, composure, and evenness of temper, especially in a difficult situation." },
  { word: "Ephemeral", pos: "adjective", definition: "Lasting for a very short time." },
  { word: "Candor", pos: "noun", definition: "The quality of being open, sincere, and honest in expression." },
  { word: "Resilient", pos: "adjective", definition: "Able to withstand or recover quickly from difficult conditions." },
  { word: "Ubiquitous", pos: "adjective", definition: "Present, appearing, or found everywhere." },
  { word: "Luminous", pos: "adjective", definition: "Full of or shedding light; bright or shining, especially in the dark." },
  { word: "Pragmatic", pos: "adjective", definition: "Dealing with things sensibly and realistically in a practical way." },
  { word: "Sanguine", pos: "adjective", definition: "Optimistic or positive, especially in an apparently bad or difficult situation." },
  { word: "Lucid", pos: "adjective", definition: "Expressed clearly; easy to understand." },
  { word: "Fortitude", pos: "noun", definition: "Courage and endurance in pain or adversity." },
  { word: "Meticulous", pos: "adjective", definition: "Showing great attention to detail; very careful and precise." },
  { word: "Serendipity", pos: "noun", definition: "The occurrence of events by chance in a happy or beneficial way." }
];

const quizProgressBadge = document.getElementById("quizProgressBadge");
const quizScoreBadge = document.getElementById("quizScoreBadge");
const quizPrompt = document.getElementById("quizPrompt");
const quizChoices = document.getElementById("quizChoices");
const quizFeedback = document.getElementById("quizFeedback");
const restartQuizBtn = document.getElementById("restartQuizBtn");
const nextQuestionBtn = document.getElementById("nextQuestionBtn");

let questions = [];
let currentIndex = 0;
let score = 0;
let answered = false;

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getWordBank() {
  let saved = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(CUSTOM_DICT_KEY) || "[]");
    if (Array.isArray(parsed)) {
      saved = parsed
        .filter((x) => x && x.word && x.definition)
        .map((x) => ({
          word: String(x.word).trim(),
          pos: String(x.pos || "word").trim(),
          definition: String(x.definition).trim(),
          fromStudentDict: true
        }));
    }
  } catch {}

  const seen = new Set(saved.map((w) => w.word.toLowerCase()));
  const extras = FALLBACK_QUIZ_WORDS.filter((w) => !seen.has(w.word.toLowerCase()));
  return [...saved, ...extras];
}

function buildQuestions() {
  const bank = getWordBank();
  const studentWords = bank.filter((w) => w.fromStudentDict);
  const pool = studentWords.length >= 2 ? shuffle([...studentWords, ...shuffle(bank).slice(0, 4)]) : shuffle(bank);
  const selected = pool.slice(0, Math.min(6, pool.length));

  return selected.map((target) => {
    const distractors = shuffle(
      bank.filter((item) => item.word.toLowerCase() !== target.word.toLowerCase())
    ).slice(0, 3);
    const options = shuffle([target, ...distractors]);
    return {
      target,
      options
    };
  });
}

function renderQuestion() {
  if (!questions.length) {
    if (quizProgressBadge) quizProgressBadge.textContent = "Quiz";
    if (quizPrompt) quizPrompt.textContent = "Add words to your dictionary or reveal daily words to practice.";
    if (quizChoices) quizChoices.innerHTML = "";
    if (nextQuestionBtn) nextQuestionBtn.hidden = true;
    return;
  }

  answered = false;
  if (nextQuestionBtn) nextQuestionBtn.hidden = true;
  if (quizFeedback) {
    quizFeedback.hidden = true;
    quizFeedback.textContent = "";
  }

  const total = questions.length;
  if (currentIndex >= total) {
    if (quizProgressBadge) quizProgressBadge.textContent = "Finished";
    if (quizScoreBadge) quizScoreBadge.textContent = `Final Score: ${score} / ${total}`;
    if (quizPrompt) {
      quizPrompt.textContent = `Quiz complete! You scored ${score} out of ${total}.`;
    }
    if (quizChoices) quizChoices.innerHTML = "";
    return;
  }

  const q = questions[currentIndex];
  if (quizProgressBadge) quizProgressBadge.textContent = `Question ${currentIndex + 1} of ${total}`;
  if (quizScoreBadge) quizScoreBadge.textContent = `Score: ${score}`;
  if (quizPrompt) {
    quizPrompt.textContent = `Which word matches this meaning (${q.target.pos})?
“${q.target.definition}”`;
  }
  if (!quizChoices) return;
  quizChoices.innerHTML = "";

  q.options.forEach((opt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "quiz-choice-btn";
    btn.textContent = opt.word;
    btn.addEventListener("click", () => handleChoice(btn, opt, q.target));
    quizChoices.appendChild(btn);
  });
}

function handleChoice(clickedBtn, chosen, target) {
  if (answered) return;
  answered = true;

  const isCorrect = chosen.word.toLowerCase() === target.word.toLowerCase();
  if (isCorrect) {
    score += 1;
  }

  const allBtns = quizChoices ? Array.from(quizChoices.querySelectorAll(".quiz-choice-btn")) : [];
  allBtns.forEach((b) => {
    b.disabled = true;
    if (b.textContent.toLowerCase() === target.word.toLowerCase()) {
      b.classList.add("is-right");
    } else if (b === clickedBtn && !isCorrect) {
      b.classList.add("is-wrong");
    }
  });

  if (quizScoreBadge) {
    quizScoreBadge.textContent = `Score: ${score}`;
  }
  if (quizFeedback) {
    quizFeedback.hidden = false;
    quizFeedback.textContent = isCorrect
      ? `Correct! "${target.word}" means: ${target.definition}`
      : `Not quite. The right word is "${target.word}" — ${target.definition}`;
  }
  if (nextQuestionBtn) {
    nextQuestionBtn.hidden = false;
    nextQuestionBtn.textContent = currentIndex + 1 < questions.length ? "Next Question" : "See Final Score";
  }
}

function startNewQuiz() {
  score = 0;
  currentIndex = 0;
  questions = buildQuestions();
  renderQuestion();
}

if (nextQuestionBtn) {
  nextQuestionBtn.addEventListener("click", () => {
    currentIndex += 1;
    renderQuestion();
  });
}

if (restartQuizBtn) {
  restartQuizBtn.addEventListener("click", startNewQuiz);
}

startNewQuiz();
