// Runs on Aspen pages. If the page shows the class table, reads it and re-reads it every 5 minutes.
// Reads only what's already on screen. Never touches your password or cookies.
(() => {
  if (window.__gradeBridgeExt) return; window.__gradeBridgeExt = true;
  const EVERY = 5 * 60 * 1000;
  const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
  const txt = (c) => clean(c && (c.innerText || c.textContent));

  function parse(doc) {
    const hc = [...doc.querySelectorAll("th,td")].find((c) => /^\s*Term\s*Performance/i.test(txt(c)));
    if (!hc) return null;
    const hrow = hc.parentNode, table = hrow.closest("table"), head = [...hrow.cells].map(txt);
    const ix = (re) => head.findIndex((h) => re.test(h));
    const I = { d: ix(/^Description/i), c: ix(/^Course/i), t: ix(/^Term$/i), te: ix(/^Teacher/i), r: ix(/^Cl.*rm/i), sc: ix(/^Unrotated/i), p: ix(/^Term\s*Performance/i), a: ix(/^Abs/i), ty: ix(/^Tdy/i), ds: ix(/^Dsm/i) };
    const tx = (r, i) => (i < 0 || !r.cells[i] ? "" : txt(r.cells[i]));
    const rows = [...table.rows].slice(hrow.rowIndex + 1).map((r) => {
      const m = tx(r, I.p).match(/([\d.]+)\s*([A-F][+-]?)?/);
      return { name: tx(r, I.d), course: tx(r, I.c), term: tx(r, I.t), teacher: tx(r, I.te), room: tx(r, I.r), schedule: tx(r, I.sc), pct: m ? parseFloat(m[1]) : null, letter: m?.[2] ?? "", abs: tx(r, I.a), tdy: tx(r, I.ty), dsm: tx(r, I.ds) };
    }).filter((c) => c.name);
    if (!rows.length) return null;
    // Which student is selected (parent accounts), and is a past year/term showing?
    let student = null;
    for (const c of doc.querySelectorAll("th,td")) {
      if (txt(c) === "Student") { const s = c.parentNode.querySelector("select"); if (s && s.selectedIndex >= 0) { student = txt(s.options[s.selectedIndex]); break; } }
    }
    const past = [...doc.querySelectorAll("select")].some((s) => [...s.options].some((o) => /^Current (Year|Term)/i.test(o.text)) && s.selectedIndex >= 0 && !/^Current/i.test(s.options[s.selectedIndex].text));
    return { rows, student, past };
  }

  const toIso = (s) => { const m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : null; };

  // Assignments page: one class's assignment list. The class code and student come from the breadcrumb.
  function parseAssignments(doc) {
    const hc = [...doc.querySelectorAll("th,td")].find((c) => /^\s*Assignment\s*Name/i.test(txt(c)));
    if (!hc) return null;
    const hrow = hc.parentNode, table = hrow.closest("table"), head = [...hrow.cells].map(txt);
    const ix = (re) => head.findIndex((h) => re.test(h));
    const I = { n: ix(/^Assignment\s*Name/i), a: ix(/^DateAsgn/i), d: ix(/^DateDue/i), s: ix(/^Score/i), f: ix(/feedback/i) };
    const crumb = txt(doc.querySelector(".breadcrumbsOuterContainer") || doc.body);
    const m = crumb.match(/::\s*(.+?)\s+-\s+([A-Z0-9]+-[A-Z0-9]+-\d+)/);
    if (!m) return null;
    const tx = (r, i) => (i < 0 || !r.cells[i] ? "" : txt(r.cells[i]));
    const items = [...table.rows].slice(hrow.rowIndex + 1).map((r) => {
      const sc = tx(r, I.s), pct = sc.match(/(-?\d+(?:\.\d+)?)\s*%/), pts = sc.match(/(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
      return { name: tx(r, I.n), assigned: toIso(tx(r, I.a)), due: toIso(tx(r, I.d)), score: pts ? `${+pts[1]}/${+pts[2]}` : sc,
        pct: pct ? parseFloat(pct[1]) : null, earned: pts ? parseFloat(pts[1]) : null, possible: pts ? parseFloat(pts[2]) : null, feedback: tx(r, I.f) };
    }).filter((x) => x.name);
    // Category must be All (a partial list gives wrong totals). Grade Term may be a quarter: the grade Aspen shows is quarterly.
    let term = "All", filtered = false;
    for (const s of doc.querySelectorAll("select")) {
      if (s.selectedIndex < 0 || ![...s.options].some((o) => txt(o) === "All")) continue;
      const sel = txt(s.options[s.selectedIndex]); if (sel === "All") continue;
      const label = txt(s.closest("td,th")?.previousElementSibling);
      if (/grade\s*term/i.test(label) && /^Q[1-4]$/.test(sel)) term = sel; else filtered = true;
    }
    return { kind: "assignments", course: m[2], student: m[1], items, filtered, term };
  }
  const read = (doc) => { const c = parse(doc); if (c) return { kind: "classes", ...c }; return parseAssignments(doc); };

  // ---- Collect assignments for every class automatically (replays what clicking a class name does) ----
  const AS_URL = () => new URL("portalAssignmentList.do?navkey=academics.classes.list.gcd", location.origin + "/aspen/").href;
  const LINK_RE = /doParamSubmit\(\s*(\d+)\s*,\s*document\.forms\[['"]([^'"]+)['"]\]\s*,\s*['"]([^'"]+)['"]\s*\)/;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const getDoc = async (url) => new DOMParser().parseFromString(await (await fetch(url, { credentials: "same-origin" })).text(), "text/html");
  function serialize(form) {
    const d = new URLSearchParams();
    for (const el of form.elements) {
      if (!el.name || el.disabled) continue;
      const t = (el.type || "").toLowerCase();
      if (["submit", "button", "image", "file", "reset"].includes(t)) continue;
      if ((t === "checkbox" || t === "radio") && !el.checked) continue;
      if (el.tagName === "SELECT") { for (const o of el.selectedOptions) d.append(el.name, o.value); continue; }
      d.append(el.name, el.value);
    }
    return d;
  }
  function classLinks(doc) {
    const seen = new Set(), out = [];
    for (const a of doc.querySelectorAll("a")) {
      const m = (a.getAttribute("href") || "").match(LINK_RE);
      if (m && !seen.has(m[3])) { seen.add(m[3]); out.push({ name: txt(a), event: m[1], form: m[2], oid: m[3] }); }
    }
    return out;
  }
  let crawling = false;
  async function crawl() {
    if (crawling) return; crawling = true;
    try {
      const links = classLinks(await getDoc(location.href));
      if (!links.length) return say("couldn't find class links on this page", true);
      let ok = 0, fail = 0, firstErr = "";
      for (let i = 0; i < links.length; i++) {
        const L = links[i];
        say(`assignments ${i + 1}/${links.length}: ${L.name.slice(0, 28)}…`);
        try {
          const fresh = await getDoc(location.href);                 // fresh form + tokens for every class
          const form = fresh.forms[L.form];
          if (!form) throw new Error("class list form not found");
          const body = serialize(form); body.set("userEvent", L.event); body.set("userParam", L.oid);
          const post = await fetch(new URL(form.getAttribute("action") || location.pathname, location.href).href, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: body.toString(), credentials: "same-origin", redirect: "manual" });  // selection happens on the POST itself; no need to load the redirect page
          await post.text();
          const page = await getDoc(AS_URL());
          const res = parseAssignments(page);
          if (!res) throw new Error(/Not Logged On/i.test(page.body?.textContent || "") ? "session expired, reload Aspen" : "no assignment table");
          if (res.filtered) throw new Error("Category filter is on");
          const last = await chrome.runtime.sendMessage({ type: "push", payload: { assignments: { course: res.course, items: res.items, term: res.term }, student: res.student } });
          if (!last.ok) throw new Error(last.msg);
          ok++;
        } catch (e) { fail++; firstErr = firstErr || `${L.name.slice(0, 24)}: ${e.message}`; }
        await sleep(600);
      }
      await getDoc(location.href);                                   // leave Aspen's remembered page where you left it
      await chrome.storage.local.set({ lastCrawl: Date.now() });
      say(`assignments synced for ${ok} of ${ok + fail} classes${fail ? ` (${firstErr})` : ""}`, ok === 0);
    } catch (e) { say("assignment sync failed: " + e.message, true); }
    finally { crawling = false; }
  }
  async function maybeCrawl() {
    const { lastCrawl = 0 } = await chrome.storage.local.get("lastCrawl");
    if (Date.now() - lastCrawl > 15 * 60 * 1000) crawl();
  }

  let pill;
  const say = (t, bad) => {
    if (!pill) {
      pill = document.createElement("div");
      pill.style.cssText = "position:fixed;right:14px;bottom:14px;z-index:2147483647;padding:8px 14px;border-radius:999px;font:600 12px system-ui;color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.35);cursor:pointer";
      pill.onclick = () => { pill.remove(); pill = null; };
      document.body.appendChild(pill);
    }
    pill.style.background = bad ? "linear-gradient(90deg,#b45309,#dc2626)" : "linear-gradient(90deg,#7c3aed,#ec4899)";
    pill.textContent = "⚡ grade bridge · " + t;
  };

  async function send(res, why) {
    if (res.kind === "assignments") {
      if (res.filtered) return say("a Category filter is on, so nothing sent (set Category to All)", true);
      const last = await chrome.runtime.sendMessage({ type: "push", payload: { assignments: { course: res.course, items: res.items, term: res.term }, student: res.student } });
      return say(last.ok ? `${res.items.length} assignments (${res.term === "All" ? "all terms" : res.term}) for ${res.course} \u00B7 ${why} \u00B7 sent ${new Date().toLocaleTimeString()}` : last.msg, !last.ok);
    }
    if (res.past) return say("a past year/term is showing, so nothing sent (pick Current Year/Term)", true);
    const last = await chrome.runtime.sendMessage({ type: "push", payload: { classes: res.rows, student: res.student } });
    say(last.ok ? `${why} \u00B7 sent ${new Date().toLocaleTimeString()}` : last.msg, !last.ok);
  }
  async function refresh() {
    try {
      const html = await (await fetch(location.href, { credentials: "same-origin" })).text();
      const res = read(new DOMParser().parseFromString(html, "text/html")) ?? read(document);
      if (res) await send(res, "refreshed");
    } catch { const live = read(document); if (live) await send(live, "page as shown"); }
  }
  function start() {
    const live = read(document);
    if (!live) return false;
    const onClasses = live.kind === "classes";
    send(live, "live page").then(() => { if (onClasses) setTimeout(maybeCrawl, 2500); });
    setInterval(async () => { await refresh(); if (onClasses) maybeCrawl(); }, EVERY);
    chrome.runtime.onMessage.addListener((m, _s, reply) => {
      if (m?.type === "sendNow") { refresh().then(() => reply(true)); return true; }
      if (m?.type === "crawl") { if (onClasses) crawl(); reply(onClasses); return true; }
    });
    return true;
  }
  if (!start()) setTimeout(start, 2000); // one retry in case the table renders late
})();
