/*************************************************
  SHORTCUTS & HELPERS
*************************************************/
const $ = sel => document.querySelector(sel);
const app = document.getElementById("app");

// Fisher-Yates Shuffle
function shuffle(array) {
  let currentIndex = array.length, randomIndex;
  while (currentIndex != 0) {
    randomIndex = Math.floor(Math.random() * currentIndex);
    currentIndex--;
    [array[currentIndex], array[randomIndex]] = [
      array[randomIndex], array[currentIndex]];
  }
  return array;
}

// Wrap words in spans for highlighting
function wrapWords(text, idPrefix) {
  if (!text) return "";
  // We add spaces around <br> tags so they don't get stuck to words
  const spaced = text.replace(/<br>/g, " <br> ");
  
  return spaced.split(' ').map((word, i) => {
    if (word.trim() === "" || word === "<br>") return word;
    return `<span id="${idPrefix}-${i}">${word}</span>`;
  }).join(' ');
}

/*************************************************
  READ ALOUD (Edge-Friendly + Highlighting)
*************************************************/
function getBestVoice() {
  const voices = window.speechSynthesis.getVoices();
  // 1. Best: Google US or Microsoft Natural (Edge)
  let best = voices.find(v => 
    (v.lang === "en-US" && v.name.includes("Google")) || 
    (v.name.includes("Microsoft") && v.name.includes("Natural") && v.name.includes("United States"))
  );
  // 2. Fallback: Any US English
  if (!best) best = voices.find(v => v.lang === "en-US");
  // 3. Fallback: Any English
  if (!best) best = voices.find(v => v.lang.startsWith("en"));
  return best;
}

if (speechSynthesis.onvoiceschanged !== undefined) {
  speechSynthesis.onvoiceschanged = getBestVoice;
}

// Global to keep audio alive in Chrome
window.activeUtterance = null;

function readAloudWithHighlight() {
  window.speechSynthesis.cancel();
  
  // Clean highlights before starting
  document.querySelectorAll('.highlight-word').forEach(el => el.classList.remove('highlight-word'));

  const parts = [];
  
  // 1. Prepare Question Text (Say "blank" for underscores)
  const qEl = document.getElementById("questionText");
  const qTextRaw = qEl.innerText; 
  const qTextAudio = qTextRaw.replace(/_+/g, "blank");
  
  parts.push({ text: qTextAudio, prefix: 'prompt' });

  // 2. Prepare Choices (in Visual Order)
  const choiceBtns = document.querySelectorAll(".choice");
  choiceBtns.forEach((btn, index) => {
    const span = btn.querySelector(".choice-text");
    const rawText = span ? span.innerText : btn.innerText;
    const cleanText = rawText.replace(/_+/g, "blank");

    parts.push({
      text: `Choice ${String.fromCharCode(65 + index)}. ${cleanText}`,
      prefix: `choice-${index}`
    });
  });

  let partIndex = 0;
  const selectedVoice = getBestVoice();

  function speakNext() {
    if (partIndex >= parts.length) {
      document.querySelectorAll('.highlight-word').forEach(el => el.classList.remove('highlight-word'));
      window.activeUtterance = null; 
      return;
    }

    const part = parts[partIndex];
    window.activeUtterance = new SpeechSynthesisUtterance(part.text);
    
    if (selectedVoice) window.activeUtterance.voice = selectedVoice;
    window.activeUtterance.lang = "en-US";
    window.activeUtterance.rate = 0.9;

    window.activeUtterance.onboundary = (event) => {
      if (event.name === 'word') {
        const textUpToHere = part.text.substring(0, event.charIndex);
        // Count words to find the matching Span ID
        let wordIndex = textUpToHere.trim().split(/\s+/).length;
        
        // Adjust index logic for array (0-based)
        if (event.charIndex === 0) wordIndex = 0;
        else if (textUpToHere.endsWith(" ")) wordIndex -= 0;
        else wordIndex -= 1;

        // Skip "Choice X" prefix
        if (part.prefix.startsWith('choice')) {
          wordIndex = wordIndex - 2; 
        }

        document.querySelectorAll('.highlight-word').forEach(el => el.classList.remove('highlight-word'));

        if (wordIndex >= 0) {
          const targetId = `${part.prefix}-${wordIndex}`;
          const targetSpan = document.getElementById(targetId);
          if (targetSpan) targetSpan.classList.add('highlight-word');
        }
      }
    };

    window.activeUtterance.onend = () => {
      partIndex++;
      speakNext();
    };

    window.speechSynthesis.speak(window.activeUtterance);
  }

  speakNext();
}

/*************************************************
  GLOBAL STATE
*************************************************/
let studentName = "";
let sections = [];
let sectionIndex = 0;
let selected = new Set();
let usedCodes = JSON.parse(localStorage.getItem("usedCodes_kids") || "[]");

/*************************************************
  TEST CODES
*************************************************/
const studentCodes = ["kids101", "kids102", "kids103", "business101"];
const teacherCode = "9377";

/*************************************************
  START SCREEN & PERSISTENCE
*************************************************/
function renderStart() {
  const savedState = localStorage.getItem("kids_business_progress");
  
  let resumeBtnHTML = "";
  if (savedState) {
    resumeBtnHTML = `<button class="start-btn" id="resumeBtn" style="background:var(--accent); color:black; margin-top:10px;">Resume Previous Test</button>`;
  }

  app.innerHTML = `
    <div class="card">
      <h2>Enter Your Name</h2>
      <input id="studentName" type="text" placeholder="Full name">
      <button class="start-btn" id="startBtn">Start New Test</button>
      ${resumeBtnHTML}
    </div>
  `;

  $("#startBtn").onclick = () => {
    studentName = $("#studentName").value.trim();
    if (!studentName) return;
    localStorage.removeItem("kids_business_progress");
    renderCodeScreen();
  };

  if (document.getElementById("resumeBtn")) {
    $("#resumeBtn").onclick = () => {
      const state = JSON.parse(savedState);
      studentName = state.studentName;
      sections = state.sections;
      sectionIndex = state.sectionIndex;
      renderQuestion();
    };
  }
}

function renderCodeScreen() {
  app.innerHTML = `
    <div class="card">
      <h2>Enter Test Code</h2>
      <input id="codeInput" type="text" placeholder="e.g. kids101">
      <button class="start-btn" id="codeBtn">Submit</button>
    </div>
  `;

  $("#codeBtn").onclick = () => {
    const code = $("#codeInput").value.trim().toLowerCase();
    if (!code) return;

    if (code === teacherCode) {
      startTest();
      return;
    }

    if (!studentCodes.includes(code)) {
      alert("Incorrect test code.");
      return;
    }

    if (usedCodes.includes(code)) {
      alert("This test code has already been used on this device.");
      return;
    }

    usedCodes.push(code);
    localStorage.setItem("usedCodes_kids", JSON.stringify(usedCodes));
    startTest();
  };
}

/*************************************************
  START TEST
*************************************************/
function startTest() {
  sections = [
    { title: "Vocabulary", data: shuffle([...VOCAB_BANK]), i: 0, correct: 0 },
    { title: "Comprehension", data: shuffle([...COMP_BANK]), i: 0, correct: 0 },
    { title: "Cloze", data: shuffle([...CLOZE_BANK]), i: 0, correct: 0 }
  ];

  sectionIndex = 0;
  saveProgress();
  renderQuestion();
}

function saveProgress() {
  const state = {
    studentName,
    sections,
    sectionIndex
  };
  localStorage.setItem("kids_business_progress", JSON.stringify(state));
}

function getCorrectIndexes(q) {
  if (Array.isArray(q.answer)) return q.answer;
  return [q.answer];
}

function isMulti(q) {
  const correct = getCorrectIndexes(q);
  return correct.length > 1 || (q.q && q.q.toLowerCase().includes("choose two"));
}

/*************************************************
  RENDER QUESTION (Fully Integrated)
*************************************************/
function renderQuestion() {
  // 1. Reset selection state
  selected.clear();

  const section = sections[sectionIndex];
  const q = section.data[section.i];
  const total = section.data.length;
  const num = section.i + 1;
  const percent = Math.round((num / total) * 100);
  const correct = getCorrectIndexes(q);
  const multi = isMulti(q);

  // 2. Prepare Question Text (Preserve newlines, wrap words)
  // Convert \n to <br> first, so wrapWords handles the visual spacing
  const safeQ = q.q.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
  const wrappedQ = wrapWords(safeQ, 'prompt');

  app.innerHTML = `
    <div class="card">
      <div class="progress-container">
        <div class="progress-text">
          ${section.title} – Question ${num} of ${total}
        </div>
        <div class="progress-bar" style="width:${percent}%"></div>
      </div>

      <p class="prompt" id="questionText">
        ${wrappedQ}
      </p>

      <button class="read-btn" id="readBtn">
        🔊 Read Question & Answers
      </button>

      ${multi ? `<p class="multi-note">(Select ${correct.length} answers.)</p>` : ""}

      <div id="choices"></div>

      <button class="submit" id="submitBtn">Submit</button>
      <button class="next" id="nextBtn" style="display:none">Next</button>
    </div>
  `;

  $("#readBtn").onclick = () => readAloudWithHighlight();

  // 3. SHUFFLE CHOICES & RENDER
  let choiceIndices = q.choices.map((_, i) => i);
  choiceIndices = shuffle(choiceIndices);

  choiceIndices.forEach((originalIndex, visualIndex) => {
    const choiceText = q.choices[originalIndex];
    const btn = document.createElement("button");
    btn.className = "choice";
    
    // VISUAL INDEX for IDs (choice-0, choice-1...) matching top-to-bottom order
    const wrappedChoice = wrapWords(choiceText, `choice-${visualIndex}`);
    btn.innerHTML = `<span class="choice-text">${wrappedChoice}</span>`;
    
    // ORIGINAL INDEX for Data (Checking against answer key)
    btn.dataset.index = originalIndex;

    btn.onclick = () => {
      if (btn.disabled) return; 
      
      if (multi) {
        btn.classList.toggle("selected");
        if (selected.has(originalIndex)) selected.delete(originalIndex);
        else selected.add(originalIndex);
      } else {
        selected.clear();
        document.querySelectorAll(".choice").forEach(b => b.classList.remove("selected"));
        selected.add(originalIndex);
        btn.classList.add("selected");
      }
    };

    $("#choices").appendChild(btn);
  });

  $("#submitBtn").onclick = submitAnswer;
  $("#nextBtn").onclick = nextQuestion;
}

function submitAnswer() {
  if (selected.size === 0) return;

  const section = sections[sectionIndex];
  const q = section.data[section.i];
  const correct = new Set(getCorrectIndexes(q));

  document.querySelectorAll(".choice").forEach((btn) => {
    const idx = parseInt(btn.dataset.index); 
    if (correct.has(idx)) btn.classList.add("correct");
    if (selected.has(idx) && !correct.has(idx)) btn.classList.add("wrong");
    btn.disabled = true;
  });

  const isCorrect = selected.size === correct.size && [...selected].every(i => correct.has(i));

  if (isCorrect) section.correct++;

  saveProgress();

  $("#submitBtn").style.display = "none";
  $("#nextBtn").style.display = "inline-block";
  $("#nextBtn").focus(); 
}

function nextQuestion() {
  const section = sections[sectionIndex];
  section.i++;

  if (section.i >= section.data.length) {
    sectionIndex++;
    if (sectionIndex >= sections.length) {
      renderResults();
      return;
    }
  }

  saveProgress();
  renderQuestion();
}

/*************************************************
  RESULTS
*************************************************/
function renderResults() {
  localStorage.removeItem("kids_business_progress");

  let totalCorrect = 0;
  let totalQuestions = 0;

  let html = `
    <div class="card">
      <h2>Test Results</h2>
      <p><strong>${studentName}</strong></p>
  `;

  sections.forEach(sec => {
    const percent = Math.round((sec.correct / sec.data.length) * 100);
    html += `<p>${sec.title}: ${sec.correct}/${sec.data.length} (${percent}%)</p>`;
    totalCorrect += sec.correct;
    totalQuestions += sec.data.length;
  });

  html += `</div>`;
  app.innerHTML = html;

  const totalPercent = (totalCorrect / totalQuestions) * 100;
  if (totalPercent >= 70) {
    launchConfetti();
  }
}

function launchConfetti() {
  if (typeof confetti === 'function') {
    const duration = 3000;
    const end = Date.now() + duration;

    (function frame() {
      confetti({
        particleCount: 5,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: ['#c62828', '#ffca28', '#0d47a1'] 
      });
      confetti({
        particleCount: 5,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: ['#c62828', '#ffca28', '#0d47a1']
      });

      if (Date.now() < end) {
        requestAnimationFrame(frame);
      }
    }());
  }
}

renderStart();