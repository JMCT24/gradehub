// Pushes grades to the local dashboard. Done here (not in the page) so Aspen's own security rules can't block it.
async function push(payload) {
  const { port = 3000 } = await chrome.storage.local.get("port");
  let last;
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/ingest`, { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify({ ...payload, via: "extension" }) });
    const j = await r.json().catch(() => ({}));
    last = { at: Date.now(), ok: r.ok, msg: r.ok ? "sent" : j.error || `dashboard said HTTP ${r.status}` };
  } catch {
    last = { at: Date.now(), ok: false, msg: "dashboard isn't running (start it with: node server.js)" };
  }
  await chrome.storage.local.set({ last });
  return last;
}
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === "push") { push(msg.payload).then(reply); return true; }
  if (msg?.type === "status") { chrome.storage.local.get(["last", "port"]).then((r) => reply({ last: r.last ?? null, port: r.port ?? 3000 })); return true; }
});
