import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// TODO: Replace with your Supabase Project URL and Anon Public Key
const SUPABASE_URL = "https://bjlgmyjydagmfnbzhasi.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_4omUBAFP-RcszlGl0REvRA_fFnE4kO9";
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let isSignUp = false;
let currentUser = null;
let activeExam = null;
let timerInterval = null;

// DOM References
const authSection = document.getElementById("auth-section");
const teacherSection = document.getElementById("teacher-section");
const studentSection = document.getElementById("student-section");
const userBar = document.getElementById("user-bar");

// --- 1. AUTHENTICATION ---
document.getElementById("toggle-auth-mode").addEventListener("click", (e) => {
  e.preventDefault();
  isSignUp = !isSignUp;
  document.getElementById("auth-title").textContent = isSignUp ? "Create Account" : "Login";
  document.getElementById("auth-submit-btn").textContent = isSignUp ? "Sign Up" : "Login";
  document.getElementById("toggle-msg").textContent = isSignUp ? "Already have an account?" : "Don't have an account?";
  document.getElementById("toggle-auth-mode").textContent = isSignUp ? "Login" : "Sign Up";
  document.getElementById("role-group").classList.toggle("hidden", !isSignUp);
});

document.getElementById("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("email").value.trim().toLowerCase();
  const password = document.getElementById("password").value;
  const role = document.getElementById("role").value;
  const errorEl = document.getElementById("auth-error");
  errorEl.textContent = "";

  if (isSignUp) {
    // Passes role in metadata so the Supabase trigger automatically inserts it into public.user_roles
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { role } }
    });
    if (error) {
      errorEl.textContent = error.message;
      return;
    }
    if (data.user) {
      await handleUserSession(data.user);
    }
  } else {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      errorEl.textContent = error.message;
      return;
    }
    await handleUserSession(data.user);
  }
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  await supabase.auth.signOut();
  handleUserSession(null);
});

async function handleUserSession(user) {
  if (!user) {
    currentUser = null;
    authSection.classList.remove("hidden");
    teacherSection.classList.add("hidden");
    studentSection.classList.add("hidden");
    userBar.classList.add("hidden");
    return;
  }

  const { data: roleData } = await supabase
    .from("user_roles")
    .select("role")
    .eq("id", user.id)
    .single();

  const role = roleData ? roleData.role : "student";
  currentUser = { uid: user.id, email: user.email, role };

  authSection.classList.add("hidden");
  userBar.classList.remove("hidden");
  document.getElementById("user-info").textContent = `${user.email} (${role.toUpperCase()})`;

  if (role === "teacher") {
    teacherSection.classList.remove("hidden");
    studentSection.classList.add("hidden");
    initTeacherDashboard();
  } else {
    studentSection.classList.remove("hidden");
    teacherSection.classList.add("hidden");
    loadStudentDashboard();
  }
}

supabase.auth.getSession().then(({ data: { session } }) => {
  handleUserSession(session?.user ?? null);
});

// --- 2. TEACHER DASHBOARD (MANUAL + BULK JSON) ---
function addQuestionBlock(prefill = null) {
  const container = document.getElementById("questions-builder");
  const div = document.createElement("div");
  div.className = "question-box";

  div.innerHTML = `
    <div class="q-box-header">
      <strong class="q-number">Question</strong>
      <button type="button" class="btn-danger-sm remove-q-btn">Remove</button>
    </div>
    <input type="text" class="q-text" placeholder="Enter question text" required />
    <div class="options-grid">
      <input type="text" class="q-opt-0" placeholder="Option A" required />
      <input type="text" class="q-opt-1" placeholder="Option B" required />
      <input type="text" class="q-opt-2" placeholder="Option C" required />
      <input type="text" class="q-opt-3" placeholder="Option D" required />
    </div>
    <label>Correct Answer:</label>
    <select class="q-correct">
      <option value="0">Option A</option>
      <option value="1">Option B</option>
      <option value="2">Option C</option>
      <option value="3">Option D</option>
    </select>
  `;

  if (prefill) {
    div.querySelector(".q-text").value = prefill.questionText || "";
    div.querySelector(".q-opt-0").value = prefill.options?.[0] || "";
    div.querySelector(".q-opt-1").value = prefill.options?.[1] || "";
    div.querySelector(".q-opt-2").value = prefill.options?.[2] || "";
    div.querySelector(".q-opt-3").value = prefill.options?.[3] || "";
    div.querySelector(".q-correct").value = String(prefill.correctIndex ?? 0);
  }

  div.querySelector(".remove-q-btn").addEventListener("click", () => {
    div.remove();
    renumberQuestions();
  });

  container.appendChild(div);
  renumberQuestions();
}

function renumberQuestions() {
  document.querySelectorAll("#questions-builder .q-number").forEach((el, i) => {
    el.textContent = `Question ${i + 1}`;
  });
}

document.getElementById("add-question-btn").addEventListener("click", () => addQuestionBlock());

document.getElementById("download-sample-btn").addEventListener("click", () => {
  const sample = [
    {
      questionText: "Which HTTP status code indicates a resource was successfully created?",
      options: ["200 OK", "201 Created", "400 Bad Request", "404 Not Found"],
      correctIndex: 1
    },
    {
      questionText: "Which data structure operates on a LIFO (Last In, First Out) principle?",
      options: ["Queue", "Linked List", "Stack", "Binary Tree"],
      correctIndex: 2
    }
  ];
  const blob = new Blob([JSON.stringify(sample, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "sample_exam_questions.json";
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("bulk-json-file").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const parsed = JSON.parse(event.target.result);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error("JSON must be a non-empty array of question objects.");
      }

      const builder = document.getElementById("questions-builder");
      builder.innerHTML = "";

      parsed.forEach((q, index) => {
        if (!q.questionText || !Array.isArray(q.options) || q.options.length !== 4 || typeof q.correctIndex !== "number") {
          throw new Error(`Invalid format at item ${index + 1}. Check questionText, 4 options, and correctIndex (0-3).`);
        }
        addQuestionBlock(q);
      });

      alert(`Loaded ${parsed.length} questions from JSON. Review them below and click Publish Exam.`);
    } catch (err) {
      alert("JSON Upload Error: " + err.message);
      e.target.value = "";
    }
  };
  reader.readAsText(file);
});

function initTeacherDashboard() {
  const builder = document.getElementById("questions-builder");
  if (builder.children.length === 0) addQuestionBlock();
  loadTeacherResults();
}

document.getElementById("create-exam-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const questionBoxes = document.querySelectorAll(".question-box");
  if (questionBoxes.length === 0) {
    alert("Please add at least one question before publishing.");
    return;
  }

  const title = document.getElementById("exam-title").value.trim();
  const durationMinutes = parseInt(document.getElementById("exam-duration").value, 10);
  const allowedStudents = document.getElementById("allowed-emails").value
    .split(",")
    .map(email => email.trim().toLowerCase())
    .filter(Boolean);

  const questions = Array.from(questionBoxes).map(box => ({
    questionText: box.querySelector(".q-text").value.trim(),
    options: [
      box.querySelector(".q-opt-0").value.trim(),
      box.querySelector(".q-opt-1").value.trim(),
      box.querySelector(".q-opt-2").value.trim(),
      box.querySelector(".q-opt-3").value.trim()
    ],
    correctIndex: parseInt(box.querySelector(".q-correct").value, 10)
  }));

  const { error } = await supabase.from("exams").insert({
    teacher_id: currentUser.uid,
    title,
    duration_minutes: durationMinutes,
    allowed_students: allowedStudents,
    questions
  });

  if (error) {
    alert("Error publishing exam: " + error.message);
    return;
  }

  alert("Exam published successfully!");
  e.target.reset();
  document.getElementById("questions-builder").innerHTML = "";
  addQuestionBlock();
});

document.getElementById("refresh-results-btn").addEventListener("click", loadTeacherResults);

async function loadTeacherResults() {
  const tbody = document.getElementById("teacher-results-body");
  tbody.innerHTML = "<tr><td colspan='4'>Loading...</td></tr>";

  const { data: submissions, error } = await supabase
    .from("submissions")
    .select("*")
    .eq("teacher_id", currentUser.uid)
    .order("submitted_at", { ascending: false });

  if (error || !submissions || submissions.length === 0) {
    tbody.innerHTML = "<tr><td colspan='4'>No submissions yet.</td></tr>";
    return;
  }

  tbody.innerHTML = "";
  submissions.forEach(sub => {
    const date = new Date(sub.submitted_at).toLocaleString();
    tbody.innerHTML += `
      <tr>
        <td>${sub.exam_title}</td>
        <td>${sub.student_email}</td>
        <td><strong>${sub.score} / ${sub.total_questions}</strong></td>
        <td>${date}</td>
      </tr>
    `;
  });
}

// --- 3. STUDENT DASHBOARD & EXAM ENGINE ---
async function loadStudentDashboard() {
  document.getElementById("student-dashboard-view").classList.remove("hidden");
  document.getElementById("exam-room-view").classList.add("hidden");
  document.getElementById("exam-review-view").classList.add("hidden");

  const listEl = document.getElementById("assigned-exams-list");
  listEl.innerHTML = "Loading assigned exams...";

  const { data: exams } = await supabase
    .from("exams")
    .select("*")
    .contains("allowed_students", [currentUser.email]);

  const { data: subs } = await supabase
    .from("submissions")
    .select("*")
    .eq("student_email", currentUser.email);

  const submissionsMap = {};
  (subs || []).forEach(s => { submissionsMap[s.exam_id] = s; });

  if (!exams || exams.length === 0) {
    listEl.innerHTML = "<p>No exams assigned to your email yet.</p>";
    return;
  }

  listEl.innerHTML = "";
  exams.forEach(exam => {
    const existingSub = submissionsMap[exam.id];
    const item = document.createElement("div");
    item.className = "exam-item";

    if (existingSub) {
      item.innerHTML = `
        <div>
          <strong>${exam.title}</strong><br/>
          <small>Completed • Score: ${existingSub.score}/${existingSub.total_questions}</small>
        </div>
        <button class="btn-secondary">View Answers</button>
      `;
      item.querySelector("button").addEventListener("click", () => showReview(exam, existingSub));
    } else {
      item.innerHTML = `
        <div>
          <strong>${exam.title}</strong><br/>
          <small>${exam.questions.length} Questions • ${exam.duration_minutes} Mins</small>
        </div>
        <button class="btn-primary">Start Exam</button>
      `;
      item.querySelector("button").addEventListener("click", () => startExam(exam));
    }
    listEl.appendChild(item);
  });
}

function startExam(exam) {
  activeExam = exam;
  document.getElementById("student-dashboard-view").classList.add("hidden");
  document.getElementById("exam-room-view").classList.remove("hidden");
  document.getElementById("active-exam-title").textContent = exam.title;

  const container = document.getElementById("exam-questions-container");
  container.innerHTML = "";

  exam.questions.forEach((q, qIdx) => {
    const qDiv = document.createElement("div");
    qDiv.className = "question-box";
    qDiv.innerHTML = `<p><strong>${qIdx + 1}. ${q.questionText}</strong></p>`;

    q.options.forEach((opt, optIdx) => {
      qDiv.innerHTML += `
        <label class="option-label">
          <input type="radio" name="q_${qIdx}" value="${optIdx}" /> ${opt}
        </label>
      `;
    });
    container.appendChild(qDiv);
  });

  let secondsRemaining = exam.duration_minutes * 60;
  updateTimerDisplay(secondsRemaining);

  timerInterval = setInterval(() => {
    secondsRemaining--;
    updateTimerDisplay(secondsRemaining);
    if (secondsRemaining <= 0) {
      clearInterval(timerInterval);
      submitExam();
    }
  }, 1000);
}

function updateTimerDisplay(totalSeconds) {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const secs = String(totalSeconds % 60).padStart(2, "0");
  document.getElementById("timer-display").textContent = `${mins}:${secs}`;
}

document.getElementById("take-exam-form").addEventListener("submit", (e) => {
  e.preventDefault();
  clearInterval(timerInterval);
  submitExam();
});

async function submitExam() {
  const studentAnswers = [];
  let score = 0;

  activeExam.questions.forEach((q, idx) => {
    const selected = document.querySelector(`input[name="q_${idx}"]:checked`);
    const ansIdx = selected ? parseInt(selected.value, 10) : -1;
    studentAnswers.push(ansIdx);
    if (ansIdx === q.correctIndex) score++;
  });

  const submissionData = {
    exam_id: activeExam.id,
    exam_title: activeExam.title,
    teacher_id: activeExam.teacher_id,
    student_email: currentUser.email,
    student_answers: studentAnswers,
    score,
    total_questions: activeExam.questions.length
  };

  const { error } = await supabase.from("submissions").insert(submissionData);
  if (error) {
    alert("Submission failed: " + error.message);
    return;
  }

  showReview(activeExam, submissionData);
}

function showReview(exam, submission) {
  document.getElementById("student-dashboard-view").classList.add("hidden");
  document.getElementById("exam-room-view").classList.add("hidden");
  document.getElementById("exam-review-view").classList.remove("hidden");

  document.getElementById("final-score-text").textContent =
    `Your Score: ${submission.score} out of ${submission.total_questions}`;

  const container = document.getElementById("answer-key-container");
  container.innerHTML = "";

  exam.questions.forEach((q, idx) => {
    const chosenIdx = submission.student_answers[idx];
    const isCorrect = chosenIdx === q.correctIndex;
    const chosenText = chosenIdx >= 0 ? q.options[chosenIdx] : "Not Answered";
    const correctText = q.options[q.correctIndex];

    container.innerHTML += `
      <div class="question-box">
        <p><strong>${idx + 1}. ${q.questionText}</strong></p>
        <p class="${isCorrect ? "correct-ans" : "wrong-ans"}">
          Your Answer: ${chosenText} ${isCorrect ? "✓" : "✗"}
        </p>
        ${!isCorrect ? `<p class="correct-ans">Correct Answer: ${correctText}</p>` : ""}
      </div>
    `;
  });
}

document.getElementById("back-to-dashboard-btn").addEventListener("click", loadStudentDashboard);