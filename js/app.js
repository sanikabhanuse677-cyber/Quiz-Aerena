/* ===================================================
   QUIZ ARENA — app.js  (Vanilla JS SPA)
=================================================== */

// ─── State ────────────────────────────────────────
const state = {
  screen: "setup",
  studentName: "",
  mode: "chapter", // 'chapter' | 'full'
  subject: "Mathematics",
  chapter: "Algebra",
  quizQuestions: [],
  currentQ: 0,
  answers: [],
  timeLeft: 0,
  timerInterval: null,
  warningShown: false,
};

// ─── Helpers ──────────────────────────────────────
const $ = (id) => document.getElementById(id);
const gradeColor = {
  A: "#849684",
  B: "#8E97B8",
  C: "#9B6B6B",
  Fail: "#c0392b",
};

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function formatTime(s) {
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    ss = s % 60;
  if (h > 0)
    return `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

function getGrade(pct) {
  if (pct >= 80) return "A";
  if (pct >= 60) return "B";
  if (pct >= 40) return "C";
  return "Fail";
}

function getRemark(pct) {
  if (pct >= 90) return "Outstanding! You are exceptional!";
  if (pct >= 80) return "Excellent! Keep up the great work!";
  if (pct >= 70) return "Very Good! You are on the right track.";
  if (pct >= 60) return "Good effort! A little more practice will help.";
  if (pct >= 40) return "Average. Focus on weak areas and revise.";
  return "Needs Improvement. Don't give up — keep studying!";
}

// ─── localStorage helpers ─────────────────────────
function getAttempts(key) {
  return parseInt(localStorage.getItem(`qa_attempts_${key}`) || "0", 10);
}
function incrementAttempts(key) {
  const n = getAttempts(key) + 1;
  localStorage.setItem(`qa_attempts_${key}`, n);
  return n;
}
function getHistory() {
  try {
    return JSON.parse(localStorage.getItem("qa_history") || "[]");
  } catch {
    return [];
  }
}
function saveHistory(rec) {
  const h = getHistory();
  h.unshift(rec);
  localStorage.setItem("qa_history", JSON.stringify(h.slice(0, 50)));
}
function getSavedName() {
  return localStorage.getItem("qa_student_name") || "";
}
function saveName(n) {
  localStorage.setItem("qa_student_name", n);
}

// ─── Screen switching ─────────────────────────────
function showScreen(id) {
  document
    .querySelectorAll(".screen")
    .forEach((s) => s.classList.remove("active"));
  $(id).classList.add("active");
  state.screen = id.replace("screen-", "");
  window.scrollTo(0, 0);
}

// ─── Setup Screen ─────────────────────────────────
function initSetupScreen() {
  // Restore saved name
  const saved = getSavedName();
  if (saved) $("name-input").value = saved;

  // Subject tokens click
  document.querySelectorAll(".token").forEach((tok) => {
    tok.addEventListener("click", () => {
      document
        .querySelectorAll(".token")
        .forEach((t) => t.classList.remove("selected"));
      tok.classList.add("selected");
      state.subject = tok.dataset.subject;
      updateChapterDropdown();
      updateAttemptsBar();
    });
  });

  // Mode cards click
  document.querySelectorAll(".mode-card").forEach((card) => {
    card.addEventListener("click", () => {
      document
        .querySelectorAll(".mode-card")
        .forEach((c) => c.classList.remove("selected"));
      card.classList.add("selected");
      state.mode = card.dataset.mode;
      const chGrp = $("chapter-group");
      if (state.mode === "chapter") chGrp.classList.add("visible");
      else chGrp.classList.remove("visible");
      updateAttemptsBar();
    });
  });

  // Chapter select
  $("chapter-select").addEventListener("change", (e) => {
    state.chapter = e.target.value;
    updateAttemptsBar();
  });

  // Start button
  $("btn-start").addEventListener("click", startQuiz);

  // History FAB
  $("btn-history-fab").addEventListener("click", () => {
    renderHistory();
    showScreen("screen-history");
  });

  // Set defaults
  updateChapterDropdown();
  updateAttemptsBar();
}

function updateChapterDropdown() {
  const sel = $("chapter-select");
  sel.innerHTML = "";
  const chapters = CHAPTERS[state.subject] || [];
  chapters.forEach((c) => {
    const o = document.createElement("option");
    o.value = c;
    o.textContent = c;
    sel.appendChild(o);
  });
  state.chapter = chapters[0] || "";
}

function updateAttemptsBar() {
  const key =
    state.mode === "chapter"
      ? `${state.mode}_${state.subject}_${state.chapter}`
      : `${state.mode}_${state.subject}`;
  const used = getAttempts(key);
  const max = MAX_ATTEMPTS[state.mode];
  const left = max - used;

  const bar = $("attempts-bar");
  bar.innerHTML = "";
  for (let i = 0; i < max; i++) {
    const s = document.createElement("span");
    s.className = `shield ${i < left ? "filled" : "empty"}`;
    s.innerHTML = `<svg viewBox="0 0 24 24"><path d="M12 2L3 7v5c0 5.25 3.75 10.15 9 11.35C17.25 22.15 21 17.25 21 12V7l-9-5z" stroke-width="2"/></svg>`;
    bar.appendChild(s);
  }
  const lbl = document.createElement("span");
  lbl.className = "lbl";
  lbl.textContent = `${left}/${max} Attempts`;
  bar.appendChild(lbl);

  $("btn-start").disabled = left <= 0;
  $("btn-start").textContent =
    left <= 0 ? "NO ATTEMPTS LEFT" : "ENTER THE ARENA →";
}

function startQuiz() {
  const nameVal = $("name-input").value.trim();
  if (!nameVal) {
    showError("Please enter your name.");
    return;
  }
  if (state.mode === "chapter" && !state.chapter) {
    showError("Please select a chapter.");
    return;
  }

  hideError();
  saveName(nameVal);
  state.studentName = nameVal;

  // Get questions
  const count = QUIZ_COUNT[state.mode];
  let pool =
    state.mode === "chapter"
      ? QUESTIONS.filter(
          (q) => q.subject === state.subject && q.chapter === state.chapter,
        )
      : QUESTIONS.filter((q) => q.subject === state.subject);

  pool = shuffle(pool);
  state.quizQuestions = pool.slice(0, Math.min(count, pool.length));
  state.answers = new Array(state.quizQuestions.length).fill(null);
  state.currentQ = 0;
  state.warningShown = false;

  // Increment attempts
  const key =
    state.mode === "chapter"
      ? `${state.mode}_${state.subject}_${state.chapter}`
      : `${state.mode}_${state.subject}`;
  incrementAttempts(key);

  // Build quiz UI
  buildQuizUI();
  showScreen("screen-quiz");

  // Start timer
  state.timeLeft = TIME_LIMIT[state.mode];
  startTimer();
}

function showError(msg) {
  const el = $("setup-error");
  el.textContent = msg;
  el.classList.add("visible");
}
function hideError() {
  $("setup-error").classList.remove("visible");
}

// ─── Timer ────────────────────────────────────────
function startTimer() {
  clearInterval(state.timerInterval);
  updateTimerDisplay();
  state.timerInterval = setInterval(() => {
    state.timeLeft--;
    updateTimerDisplay();
    if (state.timeLeft === 300 && !state.warningShown) {
      state.warningShown = true;
      showTimeToast("⚠️ 5 minutes remaining! Hurry up!");
    }
    if (state.timeLeft <= 0) {
      clearInterval(state.timerInterval);
      finishQuiz();
    }
  }, 1000);
}

function updateTimerDisplay() {
  const el = $("timer");
  el.textContent = "⏱ " + formatTime(state.timeLeft);
  el.classList.toggle("warning", state.timeLeft <= 300);
}

function showTimeToast(msg) {
  const t = $("time-toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 5000);
}

// ─── Quiz UI ──────────────────────────────────────
function buildQuizUI() {
  $("player-badge").textContent = "👤 " + state.studentName;
  $("subject-badge").textContent = state.subject;

  // Progress bar (chapter only)
  const pw = $("progress-wrap");
  pw.style.display = state.mode === "chapter" ? "block" : "none";

  renderQuestion(false);
}

function renderQuestion(animate) {
  const q = state.quizQuestions[state.currentQ];
  const idx = state.currentQ;
  const total = state.quizQuestions.length;

  // Progress
  if (state.mode === "chapter") {
    $("progress-fill").style.width = `${((idx + 1) / total) * 100}%`;
    $("progress-lbl").textContent = `Question ${idx + 1} of ${total}`;
  }
  $("q-counter").textContent = `Question ${idx + 1} of ${total}`;

  // Card
  const card = $("q-card");
  if (animate) {
    card.classList.remove("slide-in");
    void card.offsetWidth; // reflow
    card.classList.add("slide-in");
  }

  card.innerHTML = `
    <span class="q-num">Q${idx + 1}</span>
    <span class="q-chapter-tag">${q.chapter}</span>
    <p class="q-text">${q.question}</p>
    <div class="options-list" id="options-list"></div>
  `;

  const list = card.querySelector("#options-list");
  q.options.forEach((opt, i) => {
    const btn = document.createElement("button");
    btn.className = `option${state.answers[idx] === i ? " selected" : ""}`;
    btn.innerHTML = `<span class="option-letter">${String.fromCharCode(65 + i)}</span><span>${opt}</span>`;
    btn.addEventListener("click", () => selectOption(i));
    list.appendChild(btn);
  });

  // Nav buttons
  const prevBtn = $("btn-prev");
  if (idx === 0) prevBtn.classList.add("btn-hidden");
  else {
    prevBtn.classList.remove("btn-hidden");
  }

  const nextBtn = $("btn-next");
  const submitBtn = $("btn-submit");
  if (idx === total - 1) {
    nextBtn.classList.add("hidden");
    submitBtn.classList.remove("hidden");
  } else {
    nextBtn.classList.remove("hidden");
    submitBtn.classList.add("hidden");
  }

  // Dots
  renderDots();
}

function renderDots() {
  const container = $("q-dots");
  container.innerHTML = "";
  state.quizQuestions.forEach((_, i) => {
    const d = document.createElement("div");
    d.className = `dot${i === state.currentQ ? " current" : ""}${state.answers[i] !== null ? " answered" : ""}`;
    container.appendChild(d);
  });
}

function selectOption(optIdx) {
  state.answers[state.currentQ] = optIdx;
  document.querySelectorAll("#q-card .option").forEach((btn, i) => {
    btn.classList.toggle("selected", i === optIdx);
    btn.querySelector(".option-letter").style.background =
      i === optIdx ? "var(--primary)" : "";
    btn.querySelector(".option-letter").style.color =
      i === optIdx ? "#fff" : "";
  });
  renderDots();
}

function shakeCard() {
  const card = $("q-card");
  card.classList.remove("shake");
  void card.offsetWidth;
  card.classList.add("shake");
  setTimeout(() => card.classList.remove("shake"), 450);
}

function navigate(dir) {
  if (state.answers[state.currentQ] === null) {
    shakeCard();
    return;
  }
  if (dir === "next" && state.currentQ < state.quizQuestions.length - 1) {
    state.currentQ++;
    renderQuestion(true);
  } else if (dir === "prev" && state.currentQ > 0) {
    state.currentQ--;
    renderQuestion(true);
  }
}

// ─── Submit / Result ──────────────────────────────
function finishQuiz() {
  clearInterval(state.timerInterval);

  const score = state.answers.reduce((acc, ans, i) => {
    return ans !== null && ans === state.quizQuestions[i].correct
      ? acc + 1
      : acc;
  }, 0);

  const total = state.quizQuestions.length;
  const pct = (score / total) * 100;
  const grade = getGrade(pct);

  const record = {
    name: state.studentName,
    subject: state.subject,
    chapter: state.mode === "chapter" ? state.chapter : "All Chapters",
    mode: state.mode,
    score,
    total,
    pct,
    grade,
    date: new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
  };
  saveHistory(record);

  renderResult(record);
  showScreen("screen-result");
}

function renderResult(rec) {
  const { score, total, pct, grade } = rec;
  const col = gradeColor[grade];

  // Title
  $("result-title").textContent = "Quiz Complete!";

  // SVG circle
  const circ = 283;
  const fill = Math.round((score / total) * circ);
  $("score-svg-circle").setAttribute(
    "stroke-dasharray",
    `${fill} ${circ - fill}`,
  );
  $("score-svg-circle").setAttribute("stroke", col);
  $("score-big").textContent = score;
  $("score-denom").textContent = `/${total}`;

  // Stats
  $("stat-pct").textContent = pct.toFixed(1) + "%";
  $("stat-grade").textContent = grade;
  $("stat-grade").style.color = col;
  $("stat-date").textContent = rec.date;

  // Remark
  $("remark-text").textContent = '"' + getRemark(pct) + '"';

  // Review
  const reviewList = $("review-list");
  reviewList.innerHTML = "";
  state.quizQuestions.forEach((q, i) => {
    const userAns = state.answers[i];
    const isCorrect = userAns !== null && userAns === q.correct;
    const isSkipped = userAns === null;
    const cls = isCorrect ? "correct" : isSkipped ? "skipped" : "wrong";
    const badge = isCorrect
      ? '<span class="review-badge c">✓</span>'
      : isSkipped
        ? '<span class="review-badge s">—</span>'
        : '<span class="review-badge w">✗</span>';
    reviewList.innerHTML += `
      <div class="review-item ${cls}">
        <div class="review-item-hdr"><span class="review-qn">Q${i + 1}</span>${badge}</div>
        <p class="review-q-text">${q.question}</p>
        <div class="review-ans">
          ${!isCorrect && !isSkipped ? `<div class="user">Your answer: <strong>${q.options[userAns]}</strong></div>` : ""}
          ${isSkipped ? '<div class="user">Not answered</div>' : ""}
          <div class="correct-a">Correct: <strong>${q.options[q.correct]}</strong></div>
        </div>
      </div>`;
  });

  // Report card button (full exam only)
  const reportWrap = $("report-wrap");
  reportWrap.style.display = rec.mode === "full" ? "block" : "none";

  // Populate report card data
  $("rc-name").textContent = rec.name;
  $("rc-subject").textContent = rec.subject;
  $("rc-mode").textContent = rec.mode === "full" ? "Full Exam" : "Chapter Quiz";
  $("rc-date").textContent = rec.date;
  $("rc-score").textContent = `${score}/${total}`;
  $("rc-pct").textContent = pct.toFixed(1) + "%";
  $("rc-grade").textContent = grade;
  $("rc-grade").style.color = col;
  $("rc-remark").textContent = getRemark(pct);
}

// ─── History ──────────────────────────────────────
function renderHistory() {
  const h = getHistory();
  const list = $("history-list");
  const empty = $("history-empty");

  if (h.length === 0) {
    empty.style.display = "block";
    list.innerHTML = "";
    return;
  }
  empty.style.display = "none";
  list.innerHTML = "";

  h.forEach((rec) => {
    const col = gradeColor[rec.grade];
    list.innerHTML += `
      <div class="history-item">
        <div>
          <div class="history-name">${rec.name}</div>
          <div class="history-meta">${rec.subject}${rec.mode === "chapter" ? " · " + rec.chapter : " · Full Exam"}</div>
          <div class="history-date">${rec.date}</div>
        </div>
        <div class="history-right">
          <div class="history-score">${rec.score}<span class="history-total">/${rec.total}</span></div>
          <div class="history-pct">${(rec.pct || 0).toFixed(1)}%</div>
          <div class="history-grade" style="color:${col}">${rec.grade}</div>
        </div>
      </div>`;
  });
}

// ─── Event Wiring ─────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  initSetupScreen();

  // Quiz nav
  $("btn-prev").addEventListener("click", () => navigate("prev"));
  $("btn-next").addEventListener("click", () => navigate("next"));
  $("btn-submit").addEventListener("click", () => {
    if (state.answers[state.currentQ] === null) {
      shakeCard();
      return;
    }
    finishQuiz();
  });

  // Time toast dismiss
  $("time-toast").addEventListener("click", () =>
    $("time-toast").classList.remove("show"),
  );

  // Result screen buttons
  $("btn-restart").addEventListener("click", () => {
    updateAttemptsBar();
    showScreen("screen-setup");
  });
  $("btn-view-history").addEventListener("click", () => {
    renderHistory();
    showScreen("screen-history");
  });
  $("btn-report-toggle").addEventListener("click", () => {
    const rc = $("report-card");
    const showing = rc.classList.toggle("visible");
    $("btn-report-toggle").textContent = showing
      ? "Hide Report Card"
      : "📄 Generate Report Card";
  });

  // History back
  $("btn-history-back").addEventListener("click", () =>
    showScreen("screen-setup"),
  );
});
document.addEventListener("DOMContentLoaded", () => {
  initSetupScreen();

  // Quiz nav
  $("btn-prev").addEventListener("click", () => navigate("prev"));
  $("btn-next").addEventListener("click", () => navigate("next"));
  $("btn-submit").addEventListener("click", () => {
    if (state.answers[state.currentQ] === null) {
      shakeCard();
      return;
    }
    finishQuiz();
  });

  // Time toast dismiss
  $("time-toast").addEventListener("click", () =>
    $("time-toast").classList.remove("show"),
  );

  // Result screen buttons
  $("btn-restart").addEventListener("click", () => {
    updateAttemptsBar();
    showScreen("screen-setup");
  });
  $("btn-view-history").addEventListener("click", () => {
    renderHistory();
    showScreen("screen-history");
  });
  $("btn-report-toggle").addEventListener("click", () => {
    const rc = $("report-card");
    const showing = rc.classList.toggle("visible");
    $("btn-report-toggle").textContent = showing
      ? "Hide Report Card"
      : "📄 Generate Report Card";
  });

  // History back
  $("btn-history-back").addEventListener("click", () =>
    showScreen("screen-setup"),
  );
});
// ─── LOADER ─────────────────────────────────────
window.addEventListener("load", () => {
  const loader = document.getElementById("loader");

  setTimeout(() => {
    loader.classList.add("loader-hidden");

    // optional: remove from DOM after animation
    setTimeout(() => {
      loader.style.display = "none";
    }, 500);

  }, 1000); // delay for smooth UX
});