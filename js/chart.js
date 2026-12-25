// chart.js — draws one session as an SVG: every dot's reaction time, each test's middle value,
// your baseline, the 500 ms lapse line and the fade point.

const SVGNS = "http://www.w3.org/2000/svg";

function el(name, attrs, text) {
  const e = document.createElementNS(SVGNS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
}

function drawChart(svg, session) {
  while (svg.firstChild) svg.firstChild.remove();
  const tests = (session && session.tests) || [];
  const W = Math.max(300, svg.clientWidth || 600), H = W < 480 ? 230 : 270;
  const L = 56, R = 14, T = 18, B = 44;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("height", H);

  if (!tests.length) {
    svg.append(el("text", { x: W / 2, y: H / 2, "text-anchor": "middle", class: "c-empty" }, "Your first test will show up here."));
    return;
  }

  const lastT = tests[tests.length - 1].t;
  const xMax = Math.max(lastT + 3, 5), yMax = 1000;
  const x = m => L + (m / xMax) * (W - L - R);
  const y = ms => T + (1 - Math.min(ms, yMax) / yMax) * (H - T - B);

  // grid + y labels
  [0, 250, 500, 750, 1000].forEach(v => {
    svg.append(el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: "c-grid" }));
    svg.append(el("text", { x: L - 6, y: y(v) + 4, "text-anchor": "end", class: "c-lab" }, v === 1000 ? "1 s+" : v + " ms"));
  });

  // x labels (minutes)
  const step = xMax <= 6 ? 1 : xMax <= 30 ? 5 : xMax <= 90 ? 10 : 30;
  for (let m = 0; m <= xMax; m += step) {
    svg.append(el("text", { x: x(m), y: H - B + 17, "text-anchor": "middle", class: "c-lab" }, m));
  }
  svg.append(el("text", { x: W - R, y: H - 4, "text-anchor": "end", class: "c-lab" }, "minutes into session"));

  // lapse line
  svg.append(el("line", { x1: L, x2: W - R, y1: y(LAPSE_MS), y2: y(LAPSE_MS), class: "c-lapse" }));
  svg.append(el("text", { x: L + 4, y: y(LAPSE_MS) - 5, class: "c-lab c-red" }, "lapse line"));

  // baseline
  const base = summarize(tests[0]);
  if (base.median) {
    svg.append(el("line", { x1: L, x2: W - R, y1: y(base.median), y2: y(base.median), class: "c-base" }));
    svg.append(el("text", { x: L + 4, y: y(base.median) + 14, class: "c-lab" }, `your baseline ${Math.round(base.median)} ms`));
  }

  // fade point
  const fade = fadePoint(session);
  if (fade != null) {
    const fx = x(fade + 0.5);
    svg.append(el("line", { x1: fx, x2: fx, y1: T, y2: H - B, class: "c-fade" }));
    const anchor = fx > W - 120 ? "end" : "start";
    svg.append(el("text", { x: fx + (anchor === "end" ? -6 : 6), y: T + 10, "text-anchor": anchor, class: "c-lab c-fadetxt" }, `fade point · ${Math.round(fade)} min`));
  }

  // every dot of every test (each test spread across its own minute)
  tests.forEach(t => (t.trials || []).forEach(tr => {
    const cx = x(t.t + tr.s / 60);
    if (tr.rt == null) svg.append(el("circle", { cx, cy: y(yMax), r: 3.5, class: "c-miss" }));
    else svg.append(el("circle", { cx, cy: y(tr.rt), r: 3, class: tr.rt >= LAPSE_MS ? "c-dot c-slow" : "c-dot" }));
  }));

  // each test's middle reaction time, joined up
  const pts = tests.map(t => [x(t.t + 0.5), summarize(t).median]).filter(p => p[1]);
  if (pts.length > 1) svg.append(el("polyline", { points: pts.map(p => `${p[0]},${y(p[1])}`).join(" "), class: "c-line" }));
  pts.forEach(p => svg.append(el("circle", { cx: p[0], cy: y(p[1]), r: 5.5, class: "c-med" })));
}

// The AI's learned "fade curve": every past test as a dot (minutes vs % slower than baseline)
// and the hockey-stick line the model fitted, with the predicted fade minute marked.
function drawCurve(svg, curve) {
  while (svg.firstChild) svg.firstChild.remove();
  if (!curve || !curve.pts) return;
  const W = Math.max(300, svg.clientWidth || 600), H = W < 480 ? 200 : 230;
  const L = 50, R = 14, T = 16, B = 40;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("height", H);
  const tMax = Math.max(...curve.pts.map(p => p.t), curve.predicted || 0) + 5;
  const yMin = -0.1, yMax = Math.max(0.6, ...curve.pts.map(p => p.y)) ;
  const x = m => L + (m / tMax) * (W - L - R);
  const y = v => T + (1 - (Math.min(v, yMax) - yMin) / (yMax - yMin)) * (H - T - B);

  [0, 0.2, 0.4, 0.6].filter(v => v <= yMax).forEach(v => {
    svg.append(el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: "c-grid" }));
    svg.append(el("text", { x: L - 6, y: y(v) + 4, "text-anchor": "end", class: "c-lab" }, v === 0 ? "base" : `+${v * 100}%`));
  });
  const step = tMax <= 30 ? 5 : tMax <= 90 ? 10 : 30;
  for (let m = 0; m <= tMax; m += step) svg.append(el("text", { x: x(m), y: H - B + 17, "text-anchor": "middle", class: "c-lab" }, m));
  svg.append(el("text", { x: W - R, y: H - 4, "text-anchor": "end", class: "c-lab" }, "minutes into session"));

  // the "Take a break" line (15% slower)
  svg.append(el("line", { x1: L, x2: W - R, y1: y(RULES.breakSlow), y2: y(RULES.breakSlow), class: "c-lapse" }));
  svg.append(el("text", { x: L + 4, y: y(RULES.breakSlow) - 5, class: "c-lab c-red" }, "take-a-break line"));

  curve.pts.forEach(p => svg.append(el("circle", { cx: x(p.t), cy: y(p.y), r: 4.5, class: "c-med" })));

  if (curve.trend) {
    const f = t => curve.a + curve.b * Math.max(0, t - curve.knee);
    const line = [0, curve.knee, tMax].map(t => `${x(t)},${y(f(t))}`).join(" ");
    svg.append(el("polyline", { points: line, class: "c-ai" }));
    const px = x(curve.predicted);
    svg.append(el("line", { x1: px, x2: px, y1: T, y2: H - B, class: "c-fade" }));
    const anchor = px > W - 150 ? "end" : "start";
    svg.append(el("text", { x: px + (anchor === "end" ? -6 : 6), y: T + 10, "text-anchor": anchor, class: "c-lab c-fadetxt" }, `predicted fade · ${curve.predicted} min`));
  }
}
