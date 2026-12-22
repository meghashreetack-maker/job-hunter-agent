const $ = (id) => document.getElementById(id);
async function refresh() {
  const { lastStatus } = await chrome.storage.local.get("lastStatus");
  $("status").textContent = lastStatus?.text || "No run yet.";
  $("at").textContent = lastStatus?.at ? new Date(lastStatus.at).toLocaleString() : "";
  const alarms = await chrome.alarms.getAll();
  if (alarms.length) $("at").textContent += `\nNext scheduled: ${new Date(Math.min(...alarms.map((a) => a.scheduledTime))).toLocaleString()}`;
}
$("current").onclick = async () => {
  $("status").textContent = "Extracting…";
  const r = await chrome.runtime.sendMessage({ type: "extractCurrent" });
  $("status").textContent = r.text;
};
$("all").onclick = async () => {
  await chrome.runtime.sendMessage({ type: "runAll" });
  $("status").textContent = "Started — tabs will open in the background and close themselves.";
};
$("opts").onclick = () => chrome.runtime.openOptionsPage();
$("dash").onclick = async () => {
  const { dashboardUrl } = await chrome.storage.sync.get("dashboardUrl");
  chrome.tabs.create({ url: dashboardUrl || "https://job-hunter-agent-omega.vercel.app" });
};
chrome.storage.onChanged.addListener(refresh);
refresh();
