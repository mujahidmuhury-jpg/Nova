import { firebaseConfig, recaptchaSiteKey } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const panel = $("capabilityPanel");
const list = $("capabilityList");
const statusText = $("capabilitySummary");
let installPrompt = null;

const localCount = key => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value.length : 0;
  } catch { return 0; }
};
const configured = Boolean(firebaseConfig?.apiKey && firebaseConfig?.appId && firebaseConfig?.projectId &&
  !Object.values(firebaseConfig || {}).some(value => String(value).includes("REPLACE_WITH")) &&
  recaptchaSiteKey && !recaptchaSiteKey.includes("REPLACE_WITH"));

function row(name, state, detail, tone = "neutral") {
  const item = document.createElement("article");
  item.className = "capability-item";
  const top = document.createElement("div");
  top.className = "capability-item-top";
  const title = document.createElement("strong");
  title.textContent = name;
  const badge = document.createElement("span");
  badge.className = "capability-badge " + tone;
  badge.textContent = state;
  const description = document.createElement("p");
  description.textContent = detail;
  top.append(title, badge);
  item.append(top, description);
  list.append(item);
}

function renderDiagnostics() {
  list.replaceChildren();
  const secure = window.isSecureContext;
  const storage = (() => {
    try {
      const key = "__nova_diag__";
      localStorage.setItem(key, "ok");
      const okay = localStorage.getItem(key) === "ok";
      localStorage.removeItem(key);
      return okay;
    } catch { return false; }
  })();
  const speechRecognition = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const speechOutput = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  const camera = Boolean(navigator.mediaDevices?.getUserMedia);
  const notifications = !("Notification" in window) ? "Unsupported" : Notification.permission;
  const serviceWorker = "serviceWorker" in navigator;
  const chatCount = localCount("nova.chat.history.v1");
  let workspace = { tasks: 0, notes: 0, memories: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem("nova.workspace.v1") || "{}");
    workspace = {
      tasks: Array.isArray(saved.tasks) ? saved.tasks.length : 0,
      notes: Array.isArray(saved.notes) ? saved.notes.length : 0,
      memories: Array.isArray(saved.memories) ? saved.memories.length : 0
    };
  } catch { /* Show zero counts if local data is unreadable. */ }

  row("Secure browser context", secure ? "Ready" : "Needs HTTPS", secure ? "The browser reports a secure context." : "Microphone, camera and installation may require HTTPS.", secure ? "ready" : "warning");
  row("Local browser storage", storage ? "Ready" : "Unavailable", storage ? "Local chat and workspace data can be saved on this device." : "Browser storage could not be read and written.", storage ? "ready" : "warning");
  row("AI connection setup", configured ? "Configured" : "Setup required", configured ? "Firebase web settings and App Check site key are present. This does not prove the backend is reachable." : "Firebase web configuration or the App Check site key still contains a placeholder.", configured ? "ready" : "warning");
  row("Speech input", speechRecognition ? "Browser supported" : "Unavailable", speechRecognition ? "Speech recognition API exists; actual language support depends on this browser." : "This browser does not expose the Web Speech recognition API.", speechRecognition ? "ready" : "warning");
  row("Spoken replies", speechOutput ? "Browser supported" : "Unavailable", speechOutput ? "The browser exposes speech synthesis. Voice quality and languages vary by device." : "Speech synthesis is not available in this browser.", speechOutput ? "ready" : "warning");
  row("Camera access", camera ? "Permission on demand" : "Unavailable", camera ? "Camera API exists. NOVA only receives camera frames after you start the preview and grant permission." : "Camera capture is not available in this browser.", camera ? "experimental" : "warning");
  row("Notifications", notifications, notifications === "granted" ? "Browser notifications are permitted; reminders still require this page to remain open." : "Notification permission has not been granted or is unavailable.", notifications === "granted" ? "ready" : "neutral");
  row("Offline app shell", serviceWorker ? "Supported" : "Unavailable", serviceWorker ? "A service worker can cache the web shell. Remote AI requests still need internet." : "This browser does not support service workers.", serviceWorker ? "ready" : "warning");
  row("Cloud sync / account", "Not implemented", "Chat history, tasks, notes and memory are currently stored locally on this device.");
  row("General web search", "Not implemented", "URL Context can read a public URL you provide; it is not automatic web search.");
  row("Browser automation", "Not implemented", "NOVA does not independently click through websites or submit forms.");
  row("Android phone control", "Android app required", "A website cannot use Android AccessibilityService or control other phone apps.");
  row("Local data snapshot", "On this device", `Chats: ${chatCount} · Tasks: ${workspace.tasks} · Notes: ${workspace.notes} · Memories: ${workspace.memories}`);
  const available = [secure, storage, speechRecognition, speechOutput, serviceWorker].filter(Boolean).length;
  statusText.textContent = `${available}/5 core browser checks passed · ${navigator.onLine ? "Internet appears connected" : "Offline"} · Last checked ${new Date().toLocaleTimeString()}`;
}

$("capabilityToggle")?.addEventListener("click", () => {
  const open = !panel.classList.contains("open");
  panel.classList.toggle("open", open);
  $("capabilityToggle").setAttribute("aria-expanded", String(open));
  $("capabilityToggle").classList.toggle("selected", open);
  const drawer = $("novaDrawer"), scrim = $("drawerScrim"), menu = $("menuToggle");
  drawer?.classList.remove("open");
  if (drawer) drawer.setAttribute("aria-hidden", "true");
  if (scrim) scrim.hidden = true;
  menu?.setAttribute("aria-expanded", "false");
  if (open) renderDiagnostics();
});
$("refreshCapabilities")?.addEventListener("click", renderDiagnostics);
window.addEventListener("online", renderDiagnostics);
window.addEventListener("offline", renderDiagnostics);
window.addEventListener("storage", renderDiagnostics);

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
  const button = $("installNOVA");
  if (button) button.hidden = false;
});
$("installNOVA")?.addEventListener("click", async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  $("installNOVA").hidden = true;
});

if ("serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js")
      .then(() => {
        const note = $("offlineNote");
        if (note) note.textContent = "Offline shell is available after this page has been cached. AI requests still require internet.";
      })
      .catch(error => {
        console.warn("NOVA offline shell registration failed:", error);
        const note = $("offlineNote");
        if (note) note.textContent = "Offline shell setup failed in this browser: " + error.message;
      });
  }, { once: true });
}
renderDiagnostics();
