// store.js — everything is saved only in this browser (localStorage). Nothing is sent anywhere.
const STORE_KEY = "focusFade.v1";

function loadData() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE_KEY));
    if (d && Array.isArray(d.sessions)) return d;
  } catch (e) { /* storage blocked or broken: start fresh */ }
  return { v: 1, sessions: [] };
}

function saveData(data) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); return true; }
  catch (e) { return false; }
}

function deleteData() {
  try { localStorage.removeItem(STORE_KEY); } catch (e) {}
  return { v: 1, sessions: [] };
}

// Sample sessions so judges can see the learning without studying for hours.
// Made with a fixed random seed, so they're the same every time. Marked sample: true.
function makeSamples() {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const fades = [36, 42, 38, null];            // minutes when each sample session faded (null = never)
  const day = 24 * 60 * 60 * 1000;
  return fades.map((fadeAt, k) => {
    const start = Date.now() - (fades.length - k) * day - 3 * 60 * 60 * 1000;
    // tests every 10 minutes, plus one at the fade minute (a real session might test late, e.g. after a pause)
    const times = [];
    for (let t = 0; t < (fadeAt == null ? 31 : fadeAt); t += 10) times.push(t);
    if (fadeAt != null) times.push(fadeAt);
    const tests = times.map(minute => {
      const tired = minute === fadeAt;
      const trials = [];
      let s = 2 + rnd() * 6;
      while (s < 58) {
        let rt = 265 + rnd() * 50 + Math.max(0, minute - 25) * 2.2 + (tired ? 35 + rnd() * 40 : 0);
        if (tired && rnd() < 0.18) rt = rnd() < 0.3 ? null : 520 + rnd() * 300;
        trials.push({ s: Math.round(s * 10) / 10, rt: rt == null ? null : Math.round(rt) });
        s += 2 + rnd() * 6;
      }
      return { t: minute, trials, falseStarts: tired && rnd() < 0.5 ? 1 : 0 };
    });
    const last = tests[tests.length - 1].t;
    return { id: "sample-" + k, sample: true, start, end: start + (last + 1) * 60000, interval: 10, tests };
  });
}
