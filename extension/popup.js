const $ = (id) => document.getElementById(id);
async function show() {
  const { last, port } = await chrome.runtime.sendMessage({ type: "status" });
  $("port").value = port;
  const box = $("s"); box.textContent = "";
  if (!last) { box.textContent = "Nothing sent yet. Open Aspen → Academics → Classes."; return; }
  const line = document.createElement("span"); line.className = last.ok ? "ok" : "bad"; line.textContent = (last.ok ? "● " : "○ ") + last.msg;
  box.append(line, document.createElement("br"), new Date(last.at).toLocaleTimeString());
}
$("port").addEventListener("change", async () => { await chrome.storage.local.set({ port: Number($("port").value) || 3000 }); show(); });
$("open").addEventListener("click", () => chrome.tabs.create({ url: `http://127.0.0.1:${$("port").value || 3000}` }));
$("now").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try { await chrome.tabs.sendMessage(tab.id, { type: "sendNow" }); } catch { $("s").textContent = "Open Aspen's Classes page in this tab first."; return; }
  setTimeout(show, 600);
});
$("crawl").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try { const ok = await chrome.tabs.sendMessage(tab.id, { type: "crawl" }); $("s").textContent = ok ? "Syncing every class's assignments\u2026 watch the purple pill on the page." : "Open Aspen's Classes page (the class list) in this tab first."; }
  catch { $("s").textContent = "Open Aspen's Classes page (the class list) in this tab first."; }
});
show();
