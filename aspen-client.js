// Minimal Aspen (Follett X2) client: form login + cookie session + page fetch. Built for Darien (aspen.darienps.org),
// unlike the aspen-api npm package, which is hard-wired to DC Public Schools.
import { JSDOM } from "jsdom";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

export class AspenClient {
  constructor({ base, deploymentId } = {}) {
    this.base = (base || "https://aspen.darienps.org/aspen").replace(/\/+$/, "");
    this.deploymentId = deploymentId || null;
    this.jar = new Map();
  }
  #cookies() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "); }
  #store(res) {
    for (const sc of res.headers.getSetCookie?.() ?? []) {
      const pair = sc.split(";")[0], i = pair.indexOf("=");
      if (i < 1) continue;
      const k = pair.slice(0, i).trim(), v = pair.slice(i + 1).trim();
      if (/max-age=0/i.test(sc) || /expires=Thu, 01 Jan 1970/i.test(sc)) this.jar.delete(k); else this.jar.set(k, v);
    }
  }
  async request(target, { method = "GET", body, headers = {} } = {}) {
    let url = new URL(target, this.base + "/"), m = method, b = body;
    for (let hop = 0; hop < 10; hop++) {
      const res = await fetch(url, { method: m, body: b, redirect: "manual", headers: { "user-agent": UA, cookie: this.#cookies(), ...headers } });
      this.#store(res);
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) { url = new URL(loc, url); if (![307, 308].includes(res.status)) { m = "GET"; b = undefined; } continue; }
      return { status: res.status, url: url.toString(), text: await res.text() };
    }
    throw new Error("Too many redirects");
  }
  async getDoc(path) {
    const r = await this.request(path);
    return { ...r, doc: new JSDOM(r.text).window.document };
  }
  async login(username, password) {
    // Darien's /aspen/logon.do redirects to a JavaScript login page (/aspen-login/) with no form in its HTML.
    // If we find a real form we use it; otherwise we post Aspen's standard logon fields straight to logon.do.
    this.debug = {};
    const page = await this.getDoc("logon.do");
    this.debug.getLoginPage = { status: page.status, url: new URL(page.url).pathname, title: clean(page.doc.title) };
    const form = page.doc.querySelector("form[name='logonForm']") || [...page.doc.forms].find((f) => f.querySelector("input[type=password]"));
    const data = new URLSearchParams();
    let action = "logon.do";
    this.debug.formFound = !!form;
    if (form) {
      for (const el of form.elements) {
        if (!el.name || ["submit", "button", "image", "file"].includes(el.type)) continue;
        if (["checkbox", "radio"].includes(el.type) && !el.checked) continue;
        data.set(el.name, el.value ?? "");
      }
      const pw = form.querySelector("input[type=password]");
      const user = [...form.querySelectorAll("input")].find((i) => ["text", "email", ""].includes(i.type) && i.name && !/deployment|userEvent|userParam|operation|scroll|focus/i.test(i.name));
      if (!pw?.name || !user?.name) throw new Error("Login form has unexpected fields.");
      data.set(user.name, username); data.set(pw.name, password);
      action = form.getAttribute("action") || "logon.do";
    } else {
      for (const [k, v] of Object.entries({ userEvent: "930", userParam: "", operationId: "", scrollX: "0", scrollY: "0", formFocusField: "username", mobile: "false", SSOLoginDone: "" })) data.set(k, v);
      data.set("username", username); data.set("password", password);
    }
    if (this.deploymentId) data.set("deploymentId", this.deploymentId); else if (!data.get("deploymentId")) data.set("deploymentId", "x2sis");
    this.debug.postFieldNames = [...data.keys()];
    this.debug.cookiesBeforePost = [...this.jar.keys()];
    const res = await this.request(action, { method: "POST", body: data.toString(), headers: { "content-type": "application/x-www-form-urlencoded" } });
    const after = new JSDOM(res.text).window.document;
    this.debug.afterPost = { status: res.status, url: new URL(res.url).pathname, title: clean(after.title), text: clean(after.body?.textContent).slice(0, 300) };
    const stillLogin = after.querySelector("form[name='logonForm'], input[type=password]") || /logon\.do|aspen-login/i.test(res.url);
    if (stillLogin) {
      const err = new Error(/invalid|incorrect|locked/i.test(clean(after.body?.textContent))
        ? "Aspen rejected the login (wrong ID/password, or the account is locked)."
        : `Login didn't go through (ended at ${new URL(res.url).pathname}). Either the ID/password is wrong, or Darien's login needs a different request than a plain logon.do post.`);
      err.debug = this.debug;
      throw err;
    }
    return res;
  }
}

// Finds the class table by its "Term Performance" header and returns normalized rows (or null).
export function parseClassTable(doc) {
  const hc = [...doc.querySelectorAll("th,td")].find((c) => /^\s*Term\s*Performance/i.test(clean(c.textContent)));
  if (!hc) return null;
  const hrow = hc.parentNode, table = hrow.closest("table"), head = [...hrow.cells].map((c) => clean(c.textContent));
  const ix = (re) => head.findIndex((h) => re.test(h));
  const I = { d: ix(/^Description/i), c: ix(/^Course/i), t: ix(/^Term$/i), te: ix(/^Teacher/i), r: ix(/^Cl.*rm/i), p: ix(/^Term\s*Performance/i), a: ix(/^Abs/i), ty: ix(/^Tdy/i), ds: ix(/^Dsm/i) };
  const tx = (r, i) => (i < 0 || !r.cells[i] ? "" : clean(r.cells[i].textContent));
  const rows = [...table.rows].slice(hrow.rowIndex + 1).map((r) => {
    const m = tx(r, I.p).match(/([\d.]+)\s*([A-F][+-]?)?/);
    return { name: tx(r, I.d), course: tx(r, I.c), term: tx(r, I.t), teacher: tx(r, I.te), room: tx(r, I.r), pct: m ? parseFloat(m[1]) : null, letter: m?.[2] ?? "", abs: tx(r, I.a), tdy: tx(r, I.ty), dsm: tx(r, I.ds) };
  }).filter((c) => c.name);
  return rows.length ? rows : null;
}
export { clean };
