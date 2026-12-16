// Logs in and prints what the account sees, so we can wire the dashboard to the right pages.
// Prints page structure only (tab names, table headers, counts), not your grades or passwords.
//   node --env-file=.env probe.js
import { AspenClient, parseClassTable, clean } from "./aspen-client.js";
const { ASPEN_BASE, ASPEN_DEPLOYMENT, ASPEN_USERNAME: u, ASPEN_PASSWORD: p, ASPEN_CLASSES_PATH } = process.env;
if (!u || !p) { console.error("Fill in ASPEN_USERNAME and ASPEN_PASSWORD in .env first (copy .env.example to .env)."); process.exit(1); }
const shape = (v) => `${v.length} chars${v !== v.trim() ? ", HAS leading/trailing space" : ""}${/^["']|["']$/.test(v) ? ", HAS a quote at an end" : ""}`;
console.log(`Using ASPEN_BASE=${ASPEN_BASE || "(default)"}  |  username: ${shape(u)}  |  password: ${shape(p)}\n`);
const out = [];
const say = (...a) => { console.log(...a); out.push(a.join(" ")); };
try {
  const c = new AspenClient({ base: ASPEN_BASE, deploymentId: ASPEN_DEPLOYMENT });
  const r = await c.login(u, p);
  say("LOGIN OK ->", new URL(r.url).pathname);
  const home = await c.getDoc("home.do");
  say("home.do ->", new URL(home.url).pathname, "| status", home.status);
  say("\nNav-like links (text | href | onclick):");
  const seen = new Set();
  for (const a of home.doc.querySelectorAll("a")) {
    const t = clean(a.textContent);
    if (!/^(Pages|My Info|Academics|Family|Student|Groups|Calendar|Classes|Assignments|Grades|Gradebook|Schedule|Attendance|Home|Details)\b/i.test(t) || t.length > 30) continue;
    const line = `  ${t} | ${a.getAttribute("href") ?? ""} | ${clean(a.getAttribute("onclick")).slice(0, 140)}`;
    if (!seen.has(line)) { seen.add(line); say(line); }
  }
  const selects = [...home.doc.querySelectorAll("select")].filter((s) => /student|view|context/i.test(s.name + s.id)).map((s) => `${s.name || s.id} (${s.options.length} options)`);
  if (selects.length) say("\nContext/student selectors:", selects.join(", "));
  const path = ASPEN_CLASSES_PATH || "portalClassList.do?navkey=academics.classes.list";
  const cl = await c.getDoc(path);
  say(`\n${path} ->`, new URL(cl.url).pathname, "| status", cl.status);
  const rows = parseClassTable(cl.doc);
  say(rows ? `Class table FOUND: ${rows.length} classes parsed (${rows.filter((x) => x.pct != null).length} with a grade).` : "Class table NOT found on that page.");
  if (!rows) {
    const heads = [...cl.doc.querySelectorAll("table")].filter((t) => t.rows.length > 1).slice(0, 8).map((t) => [...t.rows[0].cells].map((x) => clean(x.textContent).slice(0, 25)).join(" | ")).filter(Boolean);
    say("Table headers seen:\n  " + (heads.join("\n  ") || "(none)"));
  }
  say("\nDone. Copy everything above and send it to Claude.");
} catch (e) {
  console.error("FAILED:", e?.message ?? e);
  if (e?.debug) console.error("\nDiagnostics (no secrets). Send all of this to Claude:\n" + JSON.stringify(e.debug, null, 2));
  process.exit(1);
}
