// model.js — the maths. Plain functions, no page code, so tests/test.html can check them.

const LAPSE_MS = 500;   // a reaction this slow or slower is a "lapse"
const MISS_MS = 3000;   // no reaction after 3 seconds = a missed dot (also a lapse)
const EARLY_MS = 100;   // faster than this can't be a real reaction: it's a false start

// How much worse than your baseline counts as fading
const RULES = {
  breakSlow: 0.15,   // 15% slower than baseline  -> "Take a break"
  breakLapses: 2,    // or 2+ more lapses          -> "Take a break"
  warnSlow: 0.08,    // 8% slower                  -> "Starting to fade"
  warnLapses: 1,     // or 1 more lapse            -> "Starting to fade"
  minTrials: 4,      // fewer dots than this and the test is too short to trust
};

function median(list) {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// One 60-second test -> a few numbers
// test = { t: minutes into the session, trials: [{ s: seconds into test, rt: ms or null if missed }], falseStarts }
function summarize(test) {
  const trials = (test && test.trials) || [];
  const rts = trials.map(x => (x.rt == null ? MISS_MS : x.rt));
  const misses = trials.filter(x => x.rt == null).length;
  return {
    trials: trials.length,
    median: median(rts),                              // the middle reaction time
    lapses: rts.filter(r => r >= LAPSE_MS).length,    // slow + missed
    misses,
    falseStarts: (test && test.falseStarts) || 0,
  };
}

// Compare one test with the baseline (the first test of the session)
function compare(baseTest, curTest) {
  const b = summarize(baseTest), c = summarize(curTest);
  if (b.trials < RULES.minTrials || c.trials < RULES.minTrials || !b.median) {
    return { level: "unknown", title: "Not enough dots", why: "That test was too short to compare. Try it again.", slow: 0, extra: 0, b, c };
  }
  const slow = (c.median - b.median) / b.median;      // e.g. 0.23 = 23% slower
  const extra = c.lapses - b.lapses;                  // extra lapses compared with baseline
  let level = "ok";
  if (slow >= RULES.breakSlow || extra >= RULES.breakLapses) level = "break";
  else if (slow >= RULES.warnSlow || extra >= RULES.warnLapses) level = "warn";

  const pct = Math.round(Math.abs(slow) * 100);
  const parts = [];
  if (pct === 0) parts.push("you were as fast as at the start");
  else parts.push(`you were ${pct}% ${slow > 0 ? "slower" : "faster"}`);
  if (extra > 0) parts.push(`missed or were slow on ${extra} more dot${extra === 1 ? "" : "s"}`);
  else if (extra < 0) parts.push(`had ${-extra} fewer slow dot${extra === -1 ? "" : "s"}`);
  const why = cap(parts.join(" and ")) + " than in your first test.";

  const title = { ok: "Still sharp", warn: "Starting to fade", break: "Take a break" }[level];
  return { level, title, why, slow, extra, b, c };
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// When did this session fade? = minutes at the first "Take a break" result (null if it never did)
function fadePoint(session) {
  const tests = session.tests || [];
  for (let i = 1; i < tests.length; i++) {
    if (compare(tests[0], tests[i]).level === "break") return tests[i].t;
  }
  return null;
}

// Learn across sessions: when do you usually fade, and what rhythm fits you?
function learn(sessions) {
  // finished sessions with at least 2 tests; 1-minute demo sessions don't count
  const done = sessions.filter(s => s.end && (s.tests || []).length >= 2 && !(s.interval < 5));
  const fades = done.map(fadePoint).filter(t => t != null);
  const out = { sessions: done.length, faded: fades.length, typical: null, rhythm: null, sure: false, longestClean: 0, curve: null };
  done.forEach(s => { if (fadePoint(s) == null) out.longestClean = Math.max(out.longestClean, lastTestTime(s)); });
  out.curve = typeof fitFadeCurve === "function" ? fitFadeCurve(sessions) : null;
  if (!fades.length) {
    if (out.curve && out.curve.trend) out.rhythm = rhythmFor(out.curve.predicted);
    return out;
  }
  out.typical = Math.round(median(fades));
  out.sure = fades.length >= 3;
  out.rhythm = rhythmFor(out.typical);
  return out;
}

function lastTestTime(s) { const t = s.tests || []; return t.length ? Math.round(t[t.length - 1].t) : 0; }

// Study a bit less than your usual fade time (85%), rounded down to 5 minutes
function rhythmFor(typical) {
  const study = Math.max(10, Math.floor((typical * 0.85) / 5) * 5);
  return { study, rest: study >= 45 ? 10 : 5 };
}

// ---------- The AI part: your personal "fade curve" ----------
// Focus Fade learns a small model from ALL your past tests, not just one session.
// Each test gives one point: (minutes into the session, how much slower you were than that session's baseline).
// It then fits a "hockey stick" line to those points:
//   slowdown = a                 while you're still fresh (before the knee)
//   slowdown = a + b × (t − knee) after the knee, when you start slowing down
// It tries every possible knee minute and keeps the one with the smallest error (least squares).
// That's machine learning in its simplest form: find the model that best fits your own data,
// then use it to PREDICT the future: the minute your slowdown will reach the "Take a break" line.

function curvePoints(sessions) {
  const pts = [];
  sessions.filter(s => s.end && (s.tests || []).length >= 2 && !(s.interval < 5)).forEach(s => {
    for (let i = 1; i < s.tests.length; i++) {
      const c = compare(s.tests[0], s.tests[i]);
      if (c.level !== "unknown") pts.push({ t: s.tests[i].t, y: c.slow, id: s.id });
    }
  });
  return pts;
}

// Straight-line fit of y on x (least squares). Returns a (start), b (slope) and the squared error.
function lineFit(xs, ys) {
  const n = xs.length, mx = xs.reduce((p, v) => p + v, 0) / n, my = ys.reduce((p, v) => p + v, 0) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  const b = sxx ? sxy / sxx : 0, a = my - b * mx;
  let sse = 0;
  for (let i = 0; i < n; i++) sse += (ys[i] - (a + b * xs[i])) ** 2;
  return { a, b, sse };
}

function fitFadeCurve(sessions) {
  const pts = curvePoints(sessions);
  const ids = new Set(pts.map(p => p.id));
  if (pts.length < 6 || ids.size < 2) return null;          // not enough data to learn from yet
  const ts = pts.map(p => p.t), ys = pts.map(p => p.y);
  const tMax = Math.max(...ts);
  const my = ys.reduce((p, v) => p + v, 0) / ys.length;
  const sst = ys.reduce((p, v) => p + (v - my) ** 2, 0);    // error of a flat line (no fade at all)

  let best = null;
  for (let knee = 5; knee <= tMax - 1; knee++) {
    const xs = ts.map(t => Math.max(0, t - knee));
    if (xs.filter(x => x > 0).length < 2) continue;          // need at least 2 points after the knee
    const f = lineFit(xs, ys);
    if (f.b <= 0) continue;                                   // a "fade" must get slower, not faster
    if (!best || f.sse < best.sse) best = { knee, a: f.a, b: f.b, sse: f.sse };
  }
  if (!best || !sst) return null;
  const r2 = 1 - best.sse / sst;                             // 1 = perfect fit, 0 = no better than flat
  if (r2 < 0.3) return { n: pts.length, sessions: ids.size, trend: false, pts };
  const predicted = best.a >= RULES.breakSlow ? best.knee : best.knee + (RULES.breakSlow - best.a) / best.b;
  return {
    n: pts.length, sessions: ids.size, trend: true, pts,
    knee: best.knee, a: best.a, b: best.b, r2,
    predicted: Math.round(predicted),
    perTenMin: Math.round(best.b * 10 * 100),                // % slower every 10 minutes after the knee
  };
}

// During a session: will you fade soon? (minutes from now, using the learned curve)
function forecast(curve, minutesNow) {
  if (!curve || !curve.trend) return null;
  return Math.round(curve.predicted - minutesNow);
}
