const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pal = (p) => p == null ? ["#8b8fa8", "#5b5f78"] : p >= 90 ? ["#34f5c5", "#00c2ff"] : p >= 80 ? ["#7c8cff", "#c05bff"] : p >= 70 ? ["#ffd84d", "#ff9a3c"] : p >= 60 ? ["#ff9a3c", "#ff5d73"] : ["#ff5d73", "#ff2e93"];
const tier = (p) => p == null ? ["#6b7480", "#fff"] : p >= 90 ? ["#1fa463", "#fff"] : p >= 80 ? ["#2f6fdb", "#fff"] : p >= 70 ? ["#f2a900", "#1a1300"] : p >= 60 ? ["#e8590c", "#fff"] : ["#d63939", "#fff"];
const flap = (s) => `<span class="flap${String(s).length > 4 ? " long" : ""}" role="text" aria-label="${esc(s)}">${[...String(s)].map((ch) => `<i class="${/\d/.test(ch) ? "d" : "s"}" aria-hidden="true">${esc(ch)}</i>`).join("")}</span>`;
function flipIn() {   // one-time split-flap settle on first load
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelectorAll(".flap").forEach((el, n) => {
    const ds = [...el.querySelectorAll("i.d")], fin = ds.map((d) => d.textContent); let t = 0;
    const iv = setInterval(() => { t++; ds.forEach((d, k) => { d.textContent = t > 5 + k * 2 + (n % 4) ? fin[k] : String((Math.random() * 10) | 0); }); if (t > 5 + ds.length * 2 + 4) { clearInterval(iv); ds.forEach((d, k) => (d.textContent = fin[k])); } }, 55);
  });
}
const tag = (p) => p == null ? "no grade yet" : p >= 93 ? "crushing it" : p >= 90 ? "locked in" : p >= 80 ? "solid" : p >= 70 ? "room to climb" : p >= 60 ? "needs a push" : "priority";
const r1 = (n) => Math.round(n * 100) / 100;
const ago = (ms) => { const s = Math.max(0, (Date.now() - ms) / 1000); return s < 45 ? "just now" : s < 3600 ? Math.round(s / 60) + "m ago" : s < 86400 ? Math.round(s / 3600) + "h ago" : Math.round(s / 86400) + "d ago"; };
const fmtDate = (d) => { const x = new Date(d); return isNaN(x) ? "" : x.toLocaleDateString(undefined, { month: "short", day: "numeric" }); };

let data = null, first = true, open = new Set(), panelOpen = null, bridgeCode = "", notifyOn = localStorage.getItem("notify") === "1";
let seenFeed = Number(localStorage.getItem("seenFeed") || 0), lastRenderAt = 0;

function spark(series) {
  if (series.length < 2) return "";
  const lo = Math.min(...series), hi = Math.max(...series), rg = Math.max(hi - lo, 1);
  const pts = series.map((v, i) => `${(i / (series.length - 1) * 78 + 1).toFixed(1)},${(22 - (v - lo) / rg * 20).toFixed(1)}`).join(" ");
  return `<svg class="spark" viewBox="0 0 80 24"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
const keyDate = (d) => {
  if (!d) return null; let m;
  if ((m = String(d).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return new Date(+m[1], +m[2] - 1, +m[3], 12);
  if ((m = String(d).match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/))) { let y = m[3] ? +m[3] : new Date().getFullYear(); if (y < 100) y += 2000; return new Date(y, +m[1] - 1, +m[2], 12); }
  const x = new Date(d); return isNaN(x) ? null : x;
};
function assignments(c) {
  const list = c.assignments;
  if (!list?.length) return `<p class="mut">No assignment detail yet. In Aspen, open this class and click its <b>Assignments</b> tab once. The extension sends it.</p>`;
  const ungraded = list.filter((a) => a.pct == null).length;
  const rows = [...list].sort((a, b) => (keyDate(b.due) ?? 0) - (keyDate(a.due) ?? 0)).map((a) =>
    `<tr><td>${esc(a.name)}</td><td>${a.due ? (keyDate(a.due) ? fmtDate(keyDate(a.due)) : esc(a.due)) : ""}</td><td class="r ${a.pct == null ? "mut" : ""}">${a.pct == null ? "Ungraded" : esc(a.score)}</td><td class="r">${a.pct == null ? "" : a.pct + "%"}</td></tr>`).join("");
  return `${whatIf(c)}<p class="m" style="margin:12px 0 4px">${list.length} assignments${ungraded ? ` \u00B7 ${ungraded} ungraded` : ""}</p>
    <table><thead><tr><th>Assignment</th><th>Due</th><th class="r">Score</th><th class="r">%</th></tr></thead><tbody>${rows}</tbody></table>`;
}
// What-if: points-based estimate. It's only called "exact" when it reproduces the percent Aspen itself shows.
function whatIf(c) {
  // Aspen's grade is for the current quarter, so try each stored Grade Term list and use the one that reproduces it.
  const sets = Object.entries(c.byTerm ?? { All: c.assignments });
  const score = (items) => { const g = items.filter((a) => a.earned != null && a.possible > 0); const E = g.reduce((s, a) => s + a.earned, 0), P = g.reduce((s, a) => s + a.possible, 0); return { E, P, est: P ? (E / P) * 100 : null }; };
  const scored = sets.map(([term, items]) => ({ term, ...score(items) })).filter((x) => x.P > 0);
  if (!scored.length) return "";
  const diff = (x) => (c.pct == null ? 0 : Math.abs(x.est - c.pct));
  const best = scored.reduce((a, b) => (diff(b) < diff(a) ? b : a)), exact = c.pct != null && diff(best) <= 0.6;
  const label = best.term === "All" ? "all assignments" : `${best.term} assignments`;
  const note = exact ? `<span class="ok">\u2713 matches Aspen's ${c.pct}% (using ${label})</span>`
    : `<span class="mut">estimate only: ${label} add up to ${r1(best.est)}% but Aspen shows ${c.pct ?? "\u2013"}%. Tip: on Aspen's Assignments page set Grade Term to your current quarter, so this can match exactly.</span>`;
  const w = whatIfState.get(c.name) ?? { y: 100, x: "", t: Math.min(100, Math.floor((c.pct ?? 85) / 5) * 5 + 5) };
  return `<div class="wi" data-name="${esc(c.name)}" data-e="${best.E}" data-p="${best.P}"><b>What-if</b> ${note}
    <div class="wirow">Next assignment worth <input class="wy" type="number" min="1" step="any" value="${w.y}"> pts. If I score <input class="wx" type="number" min="0" step="any" value="${w.x}" placeholder="e.g. 85"> \u2192 grade becomes <b class="wout">\u2013</b></div>
    <div class="wirow">To reach <input class="wt" type="number" min="1" max="100" step="any" value="${w.t}">% I'd need <b class="wneed">\u2013</b></div></div>`;
}
const whatIfState = new Map();
function calcWhatIf(el) {
  const E = +el.dataset.e, P = +el.dataset.p, v = (s) => el.querySelector(s).value;
  const y = parseFloat(v(".wy")), x = parseFloat(v(".wx")), t = parseFloat(v(".wt"));
  whatIfState.set(el.dataset.name, { y: v(".wy"), x: v(".wx"), t: v(".wt") });
  el.querySelector(".wout").textContent = y > 0 && x >= 0 ? r1(((E + x) / (P + y)) * 100) + "%" : "\u2013";
  const need = el.querySelector(".wneed");
  if (!(y > 0 && t > 0)) { need.textContent = "\u2013"; return; }
  const n = (t / 100) * (P + y) - E;
  need.textContent = n <= 0 ? `nothing, you're already above ${t}%` : n > y ? `${r1(n)}/${y} (more than one assignment can give)` : `${r1(n)}/${y} (${r1((n / y) * 100)}%)`;
}


// ---- GPA estimate, schedule card, CSV export ----
const PTS = { "A+": 4, A: 4, "A-": 3.7, "B+": 3.3, B: 3, "B-": 2.7, "C+": 2.3, C: 2, "C-": 1.7, "D+": 1.3, D: 1, "D-": 0.7, F: 0 };
// Darien's grading scale. Round to the nearest whole percent first (89.5 becomes 90 = A-), then look up the letter.
const letterFor = (p) => { if (p == null || !isFinite(p)) return ""; const r = Math.floor(p + 0.5); return r >= 93 ? "A" : r >= 90 ? "A-" : r >= 87 ? "B+" : r >= 83 ? "B" : r >= 80 ? "B-" : r >= 77 ? "C+" : r >= 73 ? "C" : r >= 70 ? "C-" : r >= 67 ? "D+" : r >= 63 ? "D" : r >= 60 ? "D-" : "F"; };
const isAdvisory = (c) => /^\s*advisory\b/i.test(c.name);
const effLetter = (c) => c.letter || (c.pct == null && isAdvisory(c) ? "S" : letterFor(c.pct));   // Advisory is graded S (satisfactory), not by percent
const store = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let gpaCfg = store("gpaCfg", {}); gpaCfg = { bonus: typeof gpaCfg.bonus === "number" ? gpaCfg.bonus : 0.5, skip: Array.isArray(gpaCfg.skip) ? gpaCfg.skip : [] };
const saveCfg = () => { try { localStorage.setItem("gpaCfg", JSON.stringify(gpaCfg)); } catch {} };
const bonusFor = (n) => /^\s*400\b/.test(n) ? gpaCfg.bonus : 0;   // Darien: 400-level (Honors/AP) = +0.5
function gpaOf(classes) {
  const rows = classes.filter((c) => c.pct != null && !gpaCfg.skip.includes(c.name)).map((c) => {
    const L = PTS[effLetter(c)] != null ? effLetter(c) : letterFor(c.pct), u = PTS[L];
    return { u, w: u === 0 ? 0 : u + bonusFor(c.name) };
  });
  if (!rows.length) return null;
  const m = (k) => Math.round(rows.reduce((a, r) => a + r[k], 0) / rows.length * 100) / 100;
  return { u: m("u"), w: m("w"), n: rows.length };
}
let gpaOpen = false;
function summaryBlock(s, avg) {
  const g = gpaOf(s.classes);
  const boxes = s.classes.filter((c) => c.pct != null).map((c) => `<label class="gc"><input type="checkbox" data-gc="${esc(c.name)}" ${gpaCfg.skip.includes(c.name) ? "" : "checked"}>${esc(c.name)}</label>`).join("");
  return `<div class="sum"><div class="avg" aria-label="Average ${avg == null ? "none" : r1(avg) + " percent"}">${avg == null ? "–" : flap(r1(avg)) + "<em>%</em>"}</div><div class="avgc">Average of ${s.classes.filter((c) => c.pct != null).length} classes</div>
  ${g ? `<div class="gpa2"><div><b>${g.u.toFixed(2)}</b><span>Unweighted GPA</span></div><div><b>${g.w.toFixed(2)}</b><span>Weighted GPA</span></div></div>` : ""}
  <details class="gpaset" ${gpaOpen ? "open" : ""}><summary>GPA settings</summary>
    <p>Classes count equally, graded on the standard 4.0 scale from the current-quarter grade. Weighted adds +<input class="gb" type="number" step="0.1" min="0" max="2" value="${gpaCfg.bonus}"> for 400-level classes (Honors and AP). Untick classes that don't count toward GPA. This is an estimate and may differ from the school's.</p>
    <div class="gcl">${boxes}</div></details></div>`;
}
function schedulePanel(s) {
  const rows = s.classes.filter((c) => c.schedule).sort((a, b) => a.schedule.localeCompare(b.schedule, undefined, { numeric: true }));
  if (!rows.length) return "";
  return `<div class="panel sch"><h2>Schedule</h2><table><tr><th>When</th><th>Class</th><th>Room</th><th>Teacher</th></tr>${rows.map((c) => `<tr><td>${esc(c.schedule)}</td><td>${esc(c.name)}</td><td>${esc(c.room || "")}</td><td>${esc(c.teacher || "")}</td></tr>`).join("")}</table></div>`;
}
function csvEscape(v) { v = String(v ?? ""); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function exportCsv() {
  const s = data?.state; if (!s) return;
  const head = ["Class", "Course", "Teacher", "Room", "Schedule", "Term grade %", "Letter", "Grade term", "Assignment", "Assigned", "Due", "Score", "Pct", "Earned", "Possible", "Feedback"];
  const out = [head];
  for (const c of s.classes) {
    const base = [c.name, c.course, c.teacher, c.room, c.schedule, c.pct, effLetter(c)];
    const terms = c.byTerm && Object.keys(c.byTerm).length ? Object.entries(c.byTerm) : [["", c.assignments ?? []]];
    let any = false;
    for (const [t, list] of terms) for (const a of list) { any = true; out.push([...base, t, a.name, a.assigned, a.due, a.score, a.pct, a.earned, a.possible, a.feedback]); }
    if (!any) out.push([...base, "", "", "", "", "", "", "", "", ""]);
  }
  const blob = new Blob(["﻿" + out.map((r) => r.map(csvEscape).join(",")).join("\r\n")], { type: "text/csv" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
  a.download = `grades-${new Date().toISOString().slice(0, 10)}.csv`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function connectPanel() {
  const direct = data?.hasCreds ? `<p class="ok">Direct login is on. Bridge is optional.</p>` : "";
  return `<div class="panel connect"><h2>Connect your grades</h2>${direct}
  <ol><li>Sign in to Aspen and open <b>Academics → Classes</b>.</li>
  <li>Press <b>⌘⌥J</b> to open the Console.</li>
  <li><button id="copyBridge">Copy bridge code</button> then paste it into the Console and press Enter.</li></ol>
  <p class="m">A purple pill appears in Aspen and re-reads your classes every 5 minutes. Keep that tab open. If the dashboard can't be reached, it copies the data instead, so paste it below.</p>
  <textarea id="paste" placeholder="Or paste the copied JSON here…"></textarea>
  <button id="loadPaste">Load pasted data</button> <span id="pasteMsg"></span></div>`;
}
function render() {
  const s = data?.state, hist = data?.history ?? [];
  if (!s) { $("#app").innerHTML = `<div class="h"><div class="t"><h1>Grades</h1><p class="m">No grades yet. Connect Aspen below.</p></div></div>` + connectPanel(); wire(); return; }
  const gs = s.classes.map((c) => c.pct).filter((v) => v != null), avg = gs.length ? gs.reduce((a, b) => a + b, 0) / gs.length : null;
  const stale = Date.now() - s.at > 20 * 60 * 1000;
  const feed = (data.feed ?? []).slice(0, 8).map((f) => `<div class="fe"><b>${esc(f.name)}</b><span class="${f.to > f.from ? "up" : "dn"}">${f.to > f.from ? "▲" : "▼"} ${f.from} to ${f.to}</span><span class="mut">${ago(f.at)}</span></div>`).join("")
    || `<p class="m">No grade changes yet. They show up here when a grade moves.</p>`;
  const cards = s.classes.map((c) => {
    const [c1, ct] = effLetter(c) === "S" && c.pct == null ? ["#1d8a99", "#fff"] : tier(c.pct), series = hist.map((h) => h.grades[c.name]).filter((v) => typeof v === "number");
    let prev = null; for (let k = series.length - 2; k >= 0; k--) if (series[k] !== c.pct) { prev = series[k]; break; }
    const d = prev != null && c.pct != null ? r1(c.pct - prev) : 0, isOpen = open.has(c.name);
    const sub = [c.teacher, c.room && "Room " + c.room, c.schedule, c.term, (+c.abs || +c.tdy) ? `${c.abs || 0} absent, ${c.tdy || 0} tardy` : ""].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join("");
    return `<section class="card ${isOpen ? "open" : ""}" data-name="${esc(c.name)}" style="--c:${c1};--ct:${ct}">
      <div class="row" role="button" tabindex="0" aria-expanded="${isOpen}"><div class="bullet" ${!c.letter && c.pct != null ? 'title="Letter worked out from the grading scale"' : ""}>${esc(effLetter(c) || "–")}</div>
      <div class="i"><b>${esc(c.name)}</b><div class="sub">${sub}</div></div>
      ${spark(series)}<div class="pct">${c.pct == null ? (effLetter(c) === "S" ? "<span class=\"sat\">Satisfactory</span>" : "–") : flap(c.pct) + "<em>%</em>"}${d ? `<small class="${d > 0 ? "up" : "dn"}">${d > 0 ? "▲" : "▼"} ${Math.abs(d)}</small>` : ""}</div></div>
      <div class="detail">${assignments(c)}</div></section>`;
  }).join("");
  const src = { bridge: "via bridge", aspen: "via direct login", extension: "via extension", demo: "demo data" }[s.source] ?? s.source;
  const light = document.documentElement.dataset.theme === "light" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: light)").matches);
  $("#app").innerHTML = `<div class="h ${stale ? "stale" : ""}"><div class="t"><h1>Grades</h1><p class="m"><span class="live"></span><span id="sync">Synced ${ago(s.at)}</span>${stale ? ", extension may be idle" : ""}${s.student ? ` for ${esc(s.student)}` : ""}, ${esc(src)}, current-quarter grades${data.error ? ` <span class="dn">${esc(data.error)}</span>` : ""}</p></div>
    <div class="tools"><button id="notif" class="${notifyOn ? "on" : ""}">Alerts ${notifyOn ? "on" : "off"}</button><button id="csv">Download CSV</button><button id="conn">Connect</button><button id="theme">${light ? "Dark" : "Light"} theme</button></div></div>
    ${panelOpen ? connectPanel() : ""}
    <div class="grid"><div class="main">${cards}</div>${summaryBlock(s, avg)}<div class="aside"><div class="panel"><h2>Recent changes</h2>${feed}</div>${schedulePanel(s)}</div></div>`;
  if (first) flipIn();
  first = false; lastRenderAt = s.at; wire();
}
function wire() {
  const toggle = (r) => { const c = r.parentElement, n = c.dataset.name; open.has(n) ? open.delete(n) : open.add(n); c.classList.toggle("open"); r.setAttribute("aria-expanded", open.has(n)); };
  document.querySelectorAll(".card .row").forEach((r) => { r.addEventListener("click", () => toggle(r)); r.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(r); } }); });
  document.querySelector(".gpaset")?.addEventListener("toggle", (e) => (gpaOpen = e.target.open));
  $("#theme")?.addEventListener("click", () => { const cur = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"), nx = cur === "light" ? "dark" : "light"; document.documentElement.dataset.theme = nx; try { localStorage.setItem("theme", nx); } catch {} render(); });
  document.querySelectorAll(".wi").forEach((el) => { el.addEventListener("input", () => calcWhatIf(el)); calcWhatIf(el); });
  $("#csv")?.addEventListener("click", exportCsv);
  document.querySelectorAll("[data-gc]").forEach((el) => el.addEventListener("change", () => {
    const n = el.dataset.gc; gpaCfg.skip = el.checked ? gpaCfg.skip.filter((x) => x !== n) : [...new Set([...gpaCfg.skip, n])]; saveCfg(); render(); }));
  document.querySelectorAll(".gb").forEach((el) => el.addEventListener("change", () => { const v = parseFloat(el.value); gpaCfg.bonus = isFinite(v) && v >= 0 ? v : 0; saveCfg(); render(); }));
  $("#conn")?.addEventListener("click", async () => { panelOpen = !panelOpen; render(); });
  $("#notif")?.addEventListener("click", async () => {
    if (!notifyOn) { const p = await Notification.requestPermission(); notifyOn = p === "granted"; } else notifyOn = false;
    localStorage.setItem("notify", notifyOn ? "1" : "0"); render();
  });
  $("#copyBridge")?.addEventListener("click", async (e) => { await navigator.clipboard.writeText(bridgeCode); e.target.textContent = "Copied ✓"; });
  $("#loadPaste")?.addEventListener("click", async () => {
    const msg = $("#pasteMsg");
    try {
      const r = await fetch("/api/ingest", { method: "POST", headers: { "content-type": "application/json" }, body: $("#paste").value });
      const j = await r.json(); if (!r.ok) throw new Error(j.error);
      msg.className = "ok"; msg.textContent = "Loaded ✓"; await poll();
    } catch (e) { msg.className = "err"; msg.textContent = e.message; }
  });
}
function notify() {
  const f = data?.feed ?? [], fresh = f.filter((x) => x.at > seenFeed);
  if (fresh.length) { if (notifyOn && Notification.permission === "granted" && seenFeed) fresh.slice(0, 3).forEach((x) => new Notification(`${x.name}: ${x.from} → ${x.to}`, { body: x.to > x.from ? "Grade went up 📈" : "Grade dipped" }));
    seenFeed = Math.max(...fresh.map((x) => x.at)); localStorage.setItem("seenFeed", String(seenFeed)); }
}
async function poll() {
  try {
    const next = await (await fetch("/api/state")).json();
    const changed = !data || next.state?.at !== data.state?.at || next.state?.rev !== data.state?.rev || next.error !== data.error;
    data = next; notify();
    if (changed && !document.activeElement?.matches?.("textarea,input")) render();
    else if (data.state && $("#sync")) $("#sync").textContent = "synced " + ago(data.state.at);
  } catch { /* server asleep; keep last view */ }
}
fetch("/bridge.js").then((r) => r.text()).then((t) => (bridgeCode = t)).catch(() => {});
await poll(); if (!data?.state) { panelOpen = true; render(); }
setInterval(poll, 15000);
