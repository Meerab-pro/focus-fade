// app.js — the page: sessions, the timer, the reaction test and what you see.
{
  const $ = id => document.getElementById(id);
  let data = loadData();
  let every = 10;                 // minutes between tests
  let active = null;              // the session going on now
  let selectedPast = null;        // id of the past session shown in the chart
  let breakEnd = 0;
  let audio = null;

  // ---------- helpers ----------
  const fmt = sec => { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0"); };
  const save = () => saveData(data);

  function beep() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 660; g.gain.setValueAtTime(0.15, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.5);
      o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.5);
    } catch (e) {}
  }

  // ---------- choosing how often ----------
  $("everyBtns").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    every = +b.dataset.min;
    [...$("everyBtns").children].forEach(x => x.setAttribute("aria-checked", x === b));
    $("demoNote").hidden = every !== 1;
  });

  // ---------- sessions ----------
  function startSession() {
    beep(); // also unlocks sound for later reminders
    active = { id: "s" + Date.now(), start: Date.now(), end: null, interval: every, tests: [] };
    data.sessions.push(active); save();
    show("session");
    openTest(true);
  }

  function endSession(takeBreak) {
    if (!active) return;
    active.end = Date.now();
    if (!active.tests.length) data.sessions = data.sessions.filter(s => s !== active);
    save();
    selectedPast = active.tests.length ? active.id : null;
    active = null;
    document.title = "Focus Fade";
    show("home");
    if (takeBreak) startBreak();
  }

  function nextTestAt() {
    // count from when the last test finished, so the test's own minute isn't taken from study time
    const last = active.tests[active.tests.length - 1];
    return (last && last.done ? last.done : active.start + (last ? last.t : 0) * 60000) + active.interval * 60000;
  }

  // one clock tick for everything that counts down
  setInterval(tick, 500);
  function tick() {
    if (breakEnd) {
      const left = (breakEnd - Date.now()) / 1000;
      $("breakClock").textContent = fmt(left);
      if (left <= 0) { breakEnd = 0; $("breakClock").textContent = "Done!"; beep(); }
    }
    if (!active || !$("test").hidden) return;
    $("elapsed").textContent = fmt((Date.now() - active.start) / 1000);
    if (!active.tests.length) { $("nextIn").textContent = "now"; return; }
    const left = (nextTestAt() - Date.now()) / 1000, span = active.interval * 60;
    $("nextBar").style.width = Math.min(100, 100 * (1 - left / span)) + "%";
    if (left > 0) { $("nextIn").textContent = fmt(left); $("dueCard").hidden = true; return; }
    $("nextIn").textContent = "now";
    if ($("dueCard").hidden) { $("dueCard").hidden = false; beep(); document.title = "⏰ Test time · Focus Fade"; }
  }

  // ---------- the reaction test (the PVT) ----------
  const TEST_MS = 60000;
  const R = { on: false, start: 0, trials: [], early: 0, onset: 0, showing: false, wait: 0, miss: 0, raf: 0, clock: 0, baseline: false };

  function openTest(isBaseline) {
    R.baseline = isBaseline;
    $("testHead").textContent = isBaseline ? "Test 1: your baseline" : "Reaction test";
    $("testIntro").hidden = false; $("dot").hidden = true; $("feedback").textContent = "";
    $("testLeft").textContent = "60 s"; $("testBar").style.width = "0";
    $("test").hidden = false; document.body.classList.add("lock");
    $("testGo").focus();
  }

  function runTest() {
    if (R.on) return;
    if (document.activeElement) document.activeElement.blur();   // so Space can't press a button by accident
    $("pad").focus();
    $("testIntro").hidden = true;
    Object.assign(R, { on: true, start: performance.now(), wallStart: Date.now(), trials: [], early: 0, showing: false });
    R.clock = setInterval(() => {
      const gone = performance.now() - R.start;
      $("testLeft").textContent = Math.max(0, Math.ceil((TEST_MS - gone) / 1000)) + " s";
      $("testBar").style.width = Math.min(100, gone / TEST_MS * 100) + "%";
    }, 200);
    scheduleDot();
  }

  // wait a random 2–8 seconds, so you can't predict the dot
  function scheduleDot() {
    const wait = 2000 + Math.random() * 6000, gone = performance.now() - R.start;
    if (gone + wait > TEST_MS) { R.wait = setTimeout(finishTest, Math.max(0, TEST_MS - gone)); return; }
    R.wait = setTimeout(showDot, wait);
  }

  function showDot() {
    $("feedback").textContent = "";
    $("dot").hidden = false; R.showing = true;
    R.onset = performance.now();
    const count = () => { if (!R.showing) return; $("dotMs").textContent = Math.round(performance.now() - R.onset); R.raf = requestAnimationFrame(count); };
    R.raf = requestAnimationFrame(count);
    R.miss = setTimeout(() => respond(true), MISS_MS);
  }

  function respond(missed) {
    if (!R.on) return;
    if (!R.showing) { // pressed with no dot on screen
      R.early++; flash("Too early!", "warn"); return;
    }
    const rt = performance.now() - R.onset;
    clearTimeout(R.miss); cancelAnimationFrame(R.raf);
    R.showing = false; $("dot").hidden = true;
    if (missed) { R.trials.push({ s: round1((R.onset - R.start) / 1000), rt: null }); flash("Missed it", "bad"); }
    else if (rt < EARLY_MS) { R.early++; flash("Too early!", "warn"); }
    else {
      R.trials.push({ s: round1((R.onset - R.start) / 1000), rt: Math.round(rt) });
      flash(Math.round(rt) + " ms", rt >= LAPSE_MS ? "bad" : "good");
    }
    clearTimeout(R.wait); scheduleDot();
  }
  const round1 = n => Math.round(n * 10) / 10;

  function flash(text, kind) { const f = $("feedback"); f.textContent = text; f.className = "fb " + kind; }

  function stopTest() {
    R.on = false; R.showing = false;
    clearTimeout(R.wait); clearTimeout(R.miss); clearInterval(R.clock); cancelAnimationFrame(R.raf);
    $("test").hidden = true; document.body.classList.remove("lock");
  }

  function finishTest() {
    const trials = R.trials, early = R.early, wallStart = R.wallStart;
    stopTest();
    if (!active) return;
    const t = active.tests.length ? round1((wallStart - active.start) / 60000) : 0;   // minute the test began; baseline = 0
    active.tests.push({ t, trials, falseStarts: early, done: Date.now() });
    save();
    document.title = "Focus Fade";
    $("dueCard").hidden = true;
    renderSession();
  }

  function cancelTest() {
    stopTest();
    if (active && !active.tests.length) { endSession(false); }   // no baseline: nothing to study against
  }

  $("testGo").addEventListener("click", e => { e.stopPropagation(); runTest(); });
  $("cancelTest").addEventListener("click", cancelTest);
  $("pad").addEventListener("pointerdown", e => { if (R.on) { e.preventDefault(); respond(false); } });
  document.addEventListener("keydown", e => {
    if ($("test").hidden) return;
    if (e.key === "Escape") { cancelTest(); return; }
    if (e.code === "Space" || e.key === " ") {
      e.preventDefault();
      if (e.repeat) return;
      if (R.on) respond(false); else runTest();
    }
  });

  // ---------- showing results ----------
  function renderSession() {
    const tests = active.tests;
    drawChart($("liveChart"), active);
    const card = $("resultCard");
    if (!tests.length) { card.hidden = true; return; }
    card.hidden = false;
    const last = tests[tests.length - 1], s = summarize(last), b = summarize(tests[0]);
    $("resMed").textContent = s.median ? Math.round(s.median) + " ms" : "–";
    $("resBase").textContent = b.median ? Math.round(b.median) + " ms" : "–";
    $("resLapses").textContent = s.lapses + " of " + s.trials;
    $("resEarly").textContent = s.falseStarts;
    let level = "base";
    if (tests.length === 1) {
      $("resTitle").textContent = s.trials < RULES.minTrials ? "Baseline too short" : "Baseline saved";
      $("resWhy").textContent = s.trials < RULES.minTrials
        ? "Not enough dots were caught. End the session and start again to get a good baseline."
        : `Your middle reaction time is ${Math.round(s.median)} ms. Get studying. Each new test will be compared with this one.`;
    } else {
      const c = compare(tests[0], last);
      level = c.level;
      $("resTitle").textContent = c.title;
      let fc = "";
      if (c.level !== "break") {
        const left = forecast(learn(data.sessions).curve, last.t);
        if (left != null) fc = left > 0 ? ` AI forecast: you'll probably need a break in about ${left} minutes.` : " AI forecast: you're past your usual fade time, so watch out.";
      }
      $("resWhy").textContent = c.why + (c.level === "break" ? " Your brain is asking for a rest." : c.level === "warn" ? " Keep an eye on it." : "") + fc;
    }
    card.dataset.level = level;
    $("takeBreakBtn").hidden = level !== "break";
  }

  function renderHome() {
    const L = learn(data.sessions), box = $("insight");
    const hasSample = data.sessions.some(s => s.sample);
    let h = "", p = "";
    if (L.typical != null) {
      h = L.sure ? `You usually fade after about ${L.typical} minutes.` : `Early guess: you faded after about ${L.typical} minutes.`;
      p = `Try studying for <b>${L.rhythm.study} minutes</b>, then a <b>${L.rhythm.rest}-minute break</b>. That stops you a little before you usually fade. `
        + (L.sure ? `Based on ${L.faded} sessions where you faded` : `Do ${3 - L.faded} more session${3 - L.faded === 1 ? "" : "s"} with a fade to make this surer`)
        + (L.sessions > L.faded ? `, out of ${L.sessions} sessions.` : ".");
    } else if (L.sessions) {
      h = "No fade spotted yet.";
      p = `In your longest session without a fade you lasted ${L.longestClean} minutes. Keep studying with tests on, and Focus Fade will learn when you fade.`;
    } else {
      h = "Focus Fade learns when you fade.";
      p = "After a few sessions it will tell you how long you usually stay sharp, and suggest a study and break rhythm. Want to see how it looks? Add the sample sessions below.";
    }
    const C = L.curve;
    let ai = "";
    if (C && C.trend) {
      ai = `<div class="ai-box"><span class="ai-pill">AI model · learned from ${C.n} tests in ${C.sessions} sessions</span>`
        + `<h3>Your reactions start slowing after about ${C.knee} minutes, and reach the break line at about ${C.predicted} minutes.</h3>`
        + `<p class="small">After minute ${C.knee} you get about ${C.perTenMin}% slower every 10 minutes. The purple line is the model it fitted to your dots (fit score R² = ${C.r2.toFixed(2)}).</p>`
        + `<svg id="curveChart" role="img" aria-label="Your fade curve: percent slower than baseline by minutes into a session"></svg></div>`;
    } else if (C) {
      ai = `<div class="ai-box"><span class="ai-pill">AI model · ${C.n} tests in ${C.sessions} sessions</span><h3>No clear slowdown pattern yet.</h3><p class="small">Your reaction times stay about the same through your sessions so far. Longer sessions will teach it more.</p></div>`;
    } else if (L.sessions) {
      ai = `<div class="ai-box"><span class="ai-pill">AI model</span><p class="small">After 2 sessions with at least 6 tests in total, the AI fits your personal fade curve and predicts when you'll fade.</p></div>`;
    }
    box.innerHTML = `<p class="label">What it has learned</p><h2>${h}</h2><p>${p}</p>` + ai + (hasSample ? `<p class="small">Includes sample sessions, made up for the demo.</p>` : "");
    if (C && C.trend) drawCurve($("curveChart"), C);

    const list = $("sessionList");
    const past = data.sessions.filter(s => s.end).slice().reverse();
    list.innerHTML = past.length ? "" : `<li class="none">No sessions yet.</li>`;
    past.forEach(s => {
      const fade = fadePoint(s), len = Math.max(1, Math.round((s.end - s.start) / 60000));
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button"; b.setAttribute("aria-pressed", s.id === selectedPast);
      const d = new Date(s.start);
      b.innerHTML = `<span class="when"></span><span class="what"></span><span class="tag"></span>`;
      b.querySelector(".when").textContent = d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
      b.querySelector(".what").textContent = `${len} min · ${s.tests.length} test${s.tests.length === 1 ? "" : "s"}` + (s.sample ? " · sample" : "") + (s.interval < 5 ? " · demo" : "");
      const tag = b.querySelector(".tag");
      tag.textContent = fade != null ? `faded at ${Math.round(fade)} min` : "no fade";
      tag.classList.toggle("faded", fade != null);
      b.addEventListener("click", () => { selectedPast = selectedPast === s.id ? null : s.id; renderHome(); });
      li.append(b); list.append(li);
    });

    const sel = data.sessions.find(s => s.id === selectedPast && s.end);
    $("pastDetail").hidden = !sel;
    if (sel) {
      const f = fadePoint(sel);
      $("pastTitle").textContent = new Date(sel.start).toLocaleString(undefined, { weekday: "long", hour: "numeric", minute: "2-digit" })
        + (f != null ? ` · faded at ${Math.round(f)} min` : " · no fade");
      drawChart($("pastChart"), sel);
    }
    $("sampleBtn").hidden = hasSample;
  }

  function show(view) {
    $("home").hidden = view !== "home";
    $("session").hidden = view !== "session";
    if (view === "home") renderHome(); else renderSession();
    window.scrollTo(0, 0);
  }

  // ---------- breaks ----------
  function startBreak() {
    const L = learn(data.sessions);
    breakEnd = Date.now() + ((L.rhythm && L.rhythm.rest) || 5) * 60000;
    $("breakCard").hidden = false; tick();
  }
  $("breakDone").addEventListener("click", () => { breakEnd = 0; $("breakCard").hidden = true; });

  // ---------- buttons ----------
  $("startBtn").addEventListener("click", () => { $("breakCard").hidden = true; breakEnd = 0; startSession(); });
  $("testNowBtn").addEventListener("click", () => openTest(!active.tests.length));
  $("dueBtn").addEventListener("click", () => openTest(false));
  $("endBtn").addEventListener("click", () => endSession(false));
  $("takeBreakBtn").addEventListener("click", () => endSession(true));
  $("sampleBtn").addEventListener("click", () => {
    data.sessions = makeSamples().concat(data.sessions); save();
    selectedPast = "sample-0"; renderHome();
  });
  $("deleteBtn").addEventListener("click", () => { $("deleteAsk").hidden = false; $("deleteBtn").hidden = true; });
  $("deleteNo").addEventListener("click", () => { $("deleteAsk").hidden = true; $("deleteBtn").hidden = false; });
  $("deleteYes").addEventListener("click", () => {
    data = deleteData(); selectedPast = null;
    $("deleteAsk").hidden = true; $("deleteBtn").hidden = false;
    renderHome();
  });

  // redraw charts when the screen size changes
  const ro = new ResizeObserver(() => {
    if (active) drawChart($("liveChart"), active);
    const sel = data.sessions.find(s => s.id === selectedPast && s.end);
    if (sel && !$("home").hidden) drawChart($("pastChart"), sel);
  });
  ro.observe(document.querySelector("main"));

  // ---------- start up: carry on a session if the page was reloaded ----------
  const open = data.sessions.find(s => !s.end);
  if (open && open.tests.length && Date.now() - open.start < 4 * 60 * 60 * 1000) { active = open; every = open.interval; show("session"); }
  else {
    data.sessions.forEach(s => { if (!s.end) s.end = s.tests.length ? s.start + (s.tests[s.tests.length - 1].t + 1) * 60000 : s.start; });
    data.sessions = data.sessions.filter(s => s.tests.length);
    save(); show("home");
  }
}
