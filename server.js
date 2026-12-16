import http from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { AspenClient, parseClassTable } from "./aspen-client.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, "public");
const STORE = path.join(ROOT, "data", "store.json");
const PORT = Number(process.env.PORT || 3000);
const HOST = "127.0.0.1"; // local only
const MOCK = process.env.MOCK === "1";
const POLL_MS = Number(process.env.POLL_MINUTES || 10) * 60 * 1000;
const HAS_CREDS = !!(process.env.ASPEN_USERNAME && process.env.ASPEN_PASSWORD);

let store = { state: null, history: [], feed: [] };
try { store = { ...store, ...JSON.parse(await readFile(STORE, "utf8")) }; } catch {}
const save = async () => { await mkdir(path.dirname(STORE), { recursive: true }); await writeFile(STORE, JSON.stringify(store)); };

const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);
const str = (v) => String(v ?? "").slice(0, 120);

function cleanAssignments(list) {
  return Array.isArray(list) ? list.slice(0, 300).filter((a) => a && typeof a.name === "string").map((a) => ({
    name: str(a.name), assigned: a.assigned ? str(a.assigned) : null, due: a.due ? str(a.due) : null, score: str(a.score),
    pct: num(a.pct), earned: num(a.earned), possible: num(a.possible), feedback: str(a.feedback).slice(0, 200) })) : [];
}

function cleanClasses(list) {
  return list.slice(0, 40).filter((c) => c && typeof c.name === "string" && c.name.trim()).map((c) => ({
    name: str(c.name), course: str(c.course), term: str(c.term), teacher: str(c.teacher), room: str(c.room), schedule: str(c.schedule),
    pct: num(c.pct), letter: str(c.letter).slice(0, 3), abs: str(c.abs), tdy: str(c.tdy), dsm: str(c.dsm),
    assignments: cleanAssignments(c.assignments),
  }));
}

async function commit(rawClasses, source, student = null) {
  const classes = cleanClasses(rawClasses);
  if (!classes.length) throw new Error("No classes in payload");
  // A parent account can switch between kids. Lock to one student so grades never get mixed together.
  const lock = process.env.STUDENT || store.student;
  if (student && lock && student !== lock) {
    const e = new Error(`Ignored: this page shows ${student}, but the dashboard is locked to ${lock}.`); e.code = "STUDENT"; throw e;
  }
  if (student && !store.student) store.student = student;
  const prev = store.state;
  const now = Date.now();
  // A grades-only sync must not wipe assignment detail we already have.
  if (prev) for (const c of classes) if (!c.assignments.length) {
    const old = prev.classes.find((p) => (c.course && p.course === c.course) || p.name === c.name);
    if (old?.assignments?.length) { c.assignments = old.assignments; c.byTerm = old.byTerm; }
  }
  if (prev) for (const c of classes) {
    const old = prev.classes.find((p) => p.name === c.name);
    if (old && old.pct != null && c.pct != null && old.pct !== c.pct) store.feed.unshift({ at: now, name: c.name, from: old.pct, to: c.pct });
  }
  store.feed = store.feed.slice(0, 60);
  store.state = { at: now, source, classes, student: store.student ?? null, rev: (prev?.rev ?? 0) + 1 };
  const grades = Object.fromEntries(classes.map((c) => [c.name, c.pct]));
  const last = store.history.at(-1);
  if (!last || JSON.stringify(last.grades) !== JSON.stringify(grades)) store.history.push({ at: now, grades });
  store.history = store.history.slice(-600);
  await save();
}

async function setAssignments(course, student, items, term = "All") {
  const lock = process.env.STUDENT || store.student;
  if (student && lock && student !== lock) { const e = new Error(`Ignored: this page shows ${student}, but the dashboard is locked to ${lock}.`); e.code = "STUDENT"; throw e; }
  const cls = store.state?.classes.find((c) => c.course && c.course === course);
  if (!cls) { const e = new Error(`No class with code ${course} yet. Open the Classes page first so grades sync.`); e.code = "NOCLASS"; throw e; }
  const cleaned = cleanAssignments(items);
  cls.byTerm = { ...(cls.byTerm ?? {}), [term]: cleaned };   // lists for different Grade Term filters (All, Q1..Q4)
  cls.assignments = cls.byTerm.All ?? cleaned;                // what the card shows by default
  store.state.rev = (store.state.rev ?? 0) + 1;
  await save();
}

// Direct-login route (non-SSO account, e.g. the parent/Family login). Uses our own Darien-aware client.
let client = null;
async function pullAspen() {
  const { ASPEN_BASE, ASPEN_DEPLOYMENT, ASPEN_USERNAME, ASPEN_PASSWORD, ASPEN_CLASSES_PATH } = process.env;
  const fresh = async () => { const c = new AspenClient({ base: ASPEN_BASE, deploymentId: ASPEN_DEPLOYMENT }); await c.login(ASPEN_USERNAME, ASPEN_PASSWORD); return (client = c); };
  const run = async (c) => {
    const { doc } = await c.getDoc(ASPEN_CLASSES_PATH || "portalClassList.do?navkey=academics.classes.list");
    const rows = parseClassTable(doc);
    if (!rows) throw new Error("class table not found (session expired?)");
    return rows;
  };
  let rows;
  try { rows = await run(client ?? (await fresh())); } catch (e) { rows = await run(await fresh()); } // one re-login covers expired sessions
  await commit(rows, "aspen");
}
let lastError = null;
async function poll() {
  try {
    if (MOCK) { await commit((await import("./mock.js")).default(), "demo"); }
    else if (HAS_CREDS) { await pullAspen(); }
    lastError = null;
  } catch (e) { lastError = String(e?.message ?? e); console.error("poll failed:", lastError); }
}
if (MOCK || HAS_CREDS) { poll(); setInterval(poll, MOCK ? 20_000 : POLL_MS); }

const localHost = (req) => ["127.0.0.1", "localhost"].includes(String(req.headers.host || "").split(":")[0]); // blocks DNS-rebinding reads
const readBody = (req, max = 1_000_000) => new Promise((ok, no) => {
  let n = 0; const parts = [];
  req.on("data", (c) => { n += c.length; if (n > max) { no(new Error("Payload too large")); req.destroy(); } else parts.push(c); });
  req.on("end", () => ok(Buffer.concat(parts).toString())); req.on("error", no);
});
const json = (res, code, obj, extra = {}) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store", ...extra }); res.end(JSON.stringify(obj)); };
// CORS only on the write endpoint, so no other website can read your grades from here.
const corsWrite = (req) => ({ "access-control-allow-origin": req.headers.origin || "*", "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type", "access-control-allow-private-network": "true", vary: "origin" });
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}`);
  try {
    if (!localHost(req)) { res.writeHead(403); return res.end(); }
    if (url.pathname === "/api/ingest") {
      if (req.method === "OPTIONS") { res.writeHead(204, corsWrite(req)); return res.end(); }
      if (req.method !== "POST") return json(res, 405, { error: "POST only" });
      let body; try { body = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: "Not valid JSON" }, corsWrite(req)); }
      const student = typeof body?.student === "string" && body.student.trim() ? body.student.trim().slice(0, 80) : null;
      if (body?.assignments) {
        const a = body.assignments;
        if (typeof a.course !== "string" || !Array.isArray(a.items)) return json(res, 400, { error: "Expected {assignments:{course,items:[...]}}" }, corsWrite(req));
        try { await setAssignments(a.course.slice(0, 60), student, a.items, /^(All|Q[1-4])$/.test(a.term) ? a.term : "All"); }
        catch (e) { if (e.code) return json(res, e.code === "STUDENT" ? 409 : 422, { error: e.message }, corsWrite(req)); throw e; }
        return json(res, 200, { ok: true }, corsWrite(req));
      }
      const list = Array.isArray(body) ? body : body?.classes;
      if (!Array.isArray(list)) return json(res, 400, { error: "Expected {classes:[...]}" }, corsWrite(req));
      try { await commit(list, body?.via === "extension" ? "extension" : "bridge", student); }
      catch (e) { if (e.code === "STUDENT") return json(res, 409, { error: e.message }, corsWrite(req)); throw e; }
      return json(res, 200, { ok: true }, corsWrite(req));
    }
    if (url.pathname === "/api/state") return json(res, 200, { ...store, mock: MOCK, hasCreds: HAS_CREDS, error: lastError });
    if (url.pathname === "/bridge.js") {
      const code = (await readFile(path.join(ROOT, "bridge.template.js"), "utf8")).replace("__PORT__", String(PORT));
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }); return res.end(code);
    }
    const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    const full = path.join(PUBLIC, path.normalize(file));
    if (!full.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
    const body = await readFile(full);
    res.writeHead(200, { "content-type": TYPES[path.extname(full)] ?? "application/octet-stream" }); res.end(body);
  } catch (e) {
    const missing = e?.code === "ENOENT";
    json(res, missing ? 404 : 500, { error: missing ? "Not found" : String(e?.message ?? e) });
  }
}).listen(PORT, HOST, () => console.log(`Dashboard: http://${HOST}:${PORT}${MOCK ? "  (demo data)" : HAS_CREDS ? "  (direct login)" : "  (waiting for bridge)"}`));
