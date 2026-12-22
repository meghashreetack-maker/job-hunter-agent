const $ = (id) => document.getElementById(id);
const DEF = { dashboardUrl: "https://job-hunter-agent-omega.vercel.app", token: "", times: ["08:30", "18:30"], enrich: 8, maxKeywords: 3 };
(async () => {
  const o = { ...DEF, ...(await chrome.storage.sync.get(Object.keys(DEF))) };
  $("dashboardUrl").value = o.dashboardUrl; $("token").value = o.token; $("times").value = o.times.join(", ");
  $("enrich").value = o.enrich; $("maxKeywords").value = o.maxKeywords;
})();
$("save").onclick = async () => {
  const dashboardUrl = $("dashboardUrl").value.trim().replace(/\/$/, "");
  const times = $("times").value.split(",").map((s) => s.trim()).filter((s) => /^\d{1,2}:\d{2}$/.test(s));
  try {
    const origin = new URL(dashboardUrl).origin + "/*";
    if (!/\.vercel\.app$|^http:\/\/localhost/.test(new URL(dashboardUrl).origin.replace(/:\d+$/, ""))) {
      const granted = await chrome.permissions.request({ origins: [origin] });
      if (!granted) { $("msg").textContent = "Permission for the dashboard domain was refused."; return; }
    }
  } catch { $("msg").textContent = "Invalid dashboard URL"; return; }
  await chrome.storage.sync.set({
    dashboardUrl, token: $("token").value.trim(), times: times.length ? times : DEF.times,
    enrich: Math.max(0, Math.min(15, +$("enrich").value || 0)), maxKeywords: Math.max(1, Math.min(6, +$("maxKeywords").value || 3)),
  });
  await chrome.runtime.sendMessage({ type: "reschedule" });
  $("msg").textContent = "Saved. Runs scheduled at " + (times.length ? times : DEF.times).join(" and ") + ".";
};
$("test").onclick = async () => {
  const r = await chrome.runtime.sendMessage({ type: "ping" });
  $("msg").textContent = r.ok ? "✅ Connected to dashboard." : "❌ " + r.text;
};
