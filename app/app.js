import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app-check.js";
import { getAI, getGenerativeModel, getLiveGenerativeModel, GoogleAIBackend, ResponseModality, startAudioConversation } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-ai.js";
import { firebaseConfig, recaptchaSiteKey } from "./firebase-config.js";
import { parseAgentPlan } from "./agent-core.mjs";

const $ = id => document.getElementById(id);
const chatEl = $("chat");
const input = $("prompt");
let chatSession = null;
let modelInstance = null;
let fallbackModelInstance = null;
let appCheckInstance = null;
let aiInstance = null;
let liveModelInstance = null;
let liveSession = null;
let liveController = null;
let cameraStream = null;
let videoFrameTimer = null;
let videoFrameSending = false;
let attachedText = "";
let attachedName = "";
let attachedMediaPart = null;
let attachedMediaName = "";
let thinkHarderMode = false;
let speechEnabled = true;
let recognition = null;
let firebaseReady = false;
const HISTORY_KEY = "nova.chat.history.v1";
const makeId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
function loadConversations() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter(x => x && typeof x.id === "string" && Array.isArray(x.messages)).slice(0, 30) : [];
  } catch { return []; }
}
let conversations = loadConversations();
let activeConversationId = conversations[0]?.id || "";
function persistConversations() {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(conversations)); }
  catch (error) { showNotice("Chat history could not be saved in this browser. Export important chats and clear some browser storage."); console.warn("XEVORIN history storage failed:", error); }
}
function createConversationRecord() {
  const item = { id: makeId(), title: "New conversation", updatedAt: Date.now(), messages: [] };
  conversations.unshift(item); conversations = conversations.slice(0, 30); activeConversationId = item.id;
  persistConversations(); renderHistory(); return item;
}
if (!activeConversationId) createConversationRecord();
function activeConversation() { return conversations.find(x => x.id === activeConversationId) || createConversationRecord(); }
function toGeminiHistory(messages) {
  return messages.filter(m => (m.role === "user" || m.role === "model") && m.text).slice(-60)
    .map(m => ({ role: m.role, parts: [{ text: m.text }] }));
}
function renderHistory() {
  const list = $("historyList"); if (!list) return;
  list.replaceChildren();
  const query = $("historySearch")?.value.trim().toLowerCase() || "";
  const visible = conversations.filter(item => !query || (item.title || "").toLowerCase().includes(query) || item.messages.some(message => (message.text || "").toLowerCase().includes(query)));
  if (!visible.length) { const empty = document.createElement("div"); empty.className = "history-empty"; empty.textContent = conversations.length ? "No matching conversations." : "No saved conversations yet."; list.append(empty); return; }
  visible.forEach(item => {
    const row = document.createElement("div"); row.className = "history-row";
    const open = document.createElement("button"); open.type = "button"; open.className = "history-open";
    open.textContent = (item.id === activeConversationId ? "● " : "") + (item.title || "Conversation");
    open.addEventListener("click", () => openConversation(item.id));
    const rename = document.createElement("button"); rename.type = "button"; rename.className = "history-delete"; rename.textContent = "Rename";
    rename.setAttribute("aria-label", "Rename conversation " + (item.title || ""));
    rename.addEventListener("click", () => {
      const title = prompt("Rename conversation", item.title || "Conversation");
      if (title === null) return;
      if (!title.trim()) { showNotice("Conversation title cannot be empty."); return; }
      item.title = title.trim().replace(/\s+/g, " ").slice(0, 60);
      item.updatedAt = Date.now(); persistConversations(); renderHistory();
    });
    const del = document.createElement("button"); del.type = "button"; del.className = "history-delete"; del.textContent = "Delete";
    del.setAttribute("aria-label", "Delete conversation " + (item.title || ""));
    del.addEventListener("click", () => {
      conversations = conversations.filter(x => x.id !== item.id);
      if (activeConversationId === item.id) {
        activeConversationId = conversations[0]?.id || "";
        if (!activeConversationId) createConversationRecord();
        else openConversation(activeConversationId);
      }
      persistConversations(); renderHistory();
    });
    row.append(open, rename, del); list.append(row);
  });
}
function renderRetrievedUrls(body, urls) {
  if (!Array.isArray(urls) || !urls.length) return;
  const wrap = document.createElement("div"); wrap.className = "retrieved-sources";
  const heading = document.createElement("strong"); heading.textContent = "Pages read"; wrap.append(heading);
  urls.forEach(item => {
    const raw = item?.retrievedUrl;
    if (typeof raw !== "string") return;
    const row = document.createElement("div");
    try {
      const url = new URL(raw);
      const status = item.urlRetrievalStatus || "";
      if (url.protocol === "https:") {
        const link = document.createElement("a"); link.href = url.href; link.target = "_blank";
        link.rel = "noopener noreferrer"; link.textContent = url.hostname + url.pathname.slice(0, 55);
        row.append(link);
      } else { row.textContent = "Unsupported URL protocol"; }
      if (status && status !== "URL_RETRIEVAL_STATUS_SUCCESS") {
        const note = document.createElement("small"); note.textContent = " — " + status.replaceAll("_", " ").toLowerCase(); row.append(note);
      }
    } catch { row.textContent = "Invalid retrieved URL"; }
    wrap.append(row);
  });
  if (wrap.children.length > 1) body.parentElement.append(wrap);
}
function paintMessage(role, text, urls = []) {
  $("welcome").style.display = "none";
  const node = document.createElement("article"); node.className = "msg " + (role === "user" ? "user" : "ai");
  const who = document.createElement("div"); who.className = "who"; who.textContent = role === "user" ? "YOU" : "XEVORIN";
  const body = document.createElement("div"); body.textContent = text;
  node.append(who, body); chatEl.append(node); renderRetrievedUrls(body, urls); return body;
}
function openConversation(id) {
  const item = conversations.find(x => x.id === id); if (!item) return;
  activeConversationId = id; chatEl.replaceChildren();
  $("welcome").style.display = item.messages.length ? "none" : "";
  item.messages.forEach(message => paintMessage(message.role, message.text, message.urls || []));
  if (modelInstance) chatSession = modelInstance.startChat({ history: toGeminiHistory(item.messages) });
  persistConversations(); renderHistory();
  $("historyPanel").classList.remove("open"); $("historyToggle").setAttribute("aria-expanded", "false");
}
function startNewConversation() {
  createConversationRecord(); chatEl.replaceChildren(); $("welcome").style.display = "";
  if (modelInstance) chatSession = modelInstance.startChat({ history: toGeminiHistory(activeConversation().messages) });
  renderHistory(); $("historyPanel").classList.remove("open"); $("historyToggle").setAttribute("aria-expanded", "false");
}
function saveConversationMessage(role, text, urls = []) {
  if (!text) return;
  const item = activeConversation();
  item.messages.push({ role: role === "user" ? "user" : "model", text, urls: Array.isArray(urls) ? urls : [], createdAt: Date.now() });
  item.messages = item.messages.slice(-80); item.updatedAt = Date.now();
  if (role === "user" && item.title === "New conversation") item.title = text.replace(/\s+/g, " ").slice(0, 48) || "Conversation";
  persistConversations(); renderHistory();
}
function restoreConversationView() {
  const item = activeConversation();
  chatEl.replaceChildren(); $("welcome").style.display = item.messages.length ? "none" : "";
  item.messages.forEach(message => paintMessage(message.role, message.text, message.urls || []));
  renderHistory();
}
function getWorkspaceContext() {
  try {
    const data = JSON.parse(localStorage.getItem("nova.workspace.v1") || "{}");
    const memories = Array.isArray(data.memories) ? data.memories.map(x => x.text).filter(Boolean).slice(0, 30) : [];
    const tasks = Array.isArray(data.tasks) ? data.tasks.filter(x => x && !x.done).slice(0, 20) : [];
    const lines = [];
    if (memories.length) lines.push("User-approved saved memory:\n" + memories.map(x => "- " + x).join("\n"));
    if (tasks.length) lines.push("Open tasks saved in the user's local XEVORIN workspace:\n" + tasks.map(x => "- " + x.title + (x.due ? " (due " + x.due + ")" : "")).join("\n"));
    return lines.length ? "[Private local workspace context — use only when relevant; do not expose it unnecessarily]\n" + lines.join("\n\n") : "";
  } catch { return ""; }
}

function setConnection(state, kind = "") {
  $("connectionState").textContent = state;
  $("connectionDot").className = "dot" + (kind ? " " + kind : "");
}
function showNotice(message) {
  const el = $("setupNotice");
  el.textContent = message;
  el.style.display = "block";
}
function errorDetails(error) {
  const code = error?.code ? String(error.code) : "";
  const message = error?.message ? String(error.message) : String(error || "Unknown error");
  return (code ? code + ": " : "") + message;
}
function configured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.appId && firebaseConfig.projectId &&
    !Object.values(firebaseConfig).some(v => String(v).includes("REPLACE_WITH")) &&
    recaptchaSiteKey && !recaptchaSiteKey.includes("REPLACE_WITH"));
}
function addMessage(role, text) {
  const body = paintMessage(role, text);
  if (text) saveConversationMessage(role, text);
  body.parentElement.scrollIntoView({ behavior: "smooth", block: "end" });
  return body;
}
const speechLanguageSelect = $("speechLanguage");
const SPEECH_LANGUAGE_KEY = "xevorin.speech.language.v1";
function selectedSpeechLanguage() {
  return speechLanguageSelect?.value || "bn-BD";
}
if (speechLanguageSelect) {
  const savedSpeechLanguage = localStorage.getItem(SPEECH_LANGUAGE_KEY);
  if (savedSpeechLanguage && [...speechLanguageSelect.options].some(option => option.value === savedSpeechLanguage)) {
    speechLanguageSelect.value = savedSpeechLanguage;
  }
  speechLanguageSelect.addEventListener("change", () => {
    localStorage.setItem(SPEECH_LANGUAGE_KEY, selectedSpeechLanguage());
    if (recognition) recognition.lang = selectedSpeechLanguage();
  });
}
function speechLocaleForText(text) {
  if (/[\u0980-\u09FF]/u.test(text)) return "bn-BD";
  if (/[\u0900-\u097F]/u.test(text)) return "hi-IN";
  if (/[\u0600-\u06FF]/u.test(text)) {
    return selectedSpeechLanguage() === "ur-PK" ? "ur-PK" : "ar-SA";
  }
  if (/[\u0400-\u04FF]/u.test(text)) return "ru-RU";
  const selected = selectedSpeechLanguage();
  return selected === "bn-BD" ? (navigator.language || "en-US") : selected;
}
function speak(text) {
  if (!speechEnabled || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = speechLocaleForText(text);
  speechSynthesis.speak(utterance);
}

/* The same starfield, particle globe, and five animated orbit rings as the XEVORIN landing page. */
const space = $("space");
const sctx = space.getContext("2d");
let W = 0, H = 0, stars = [];
function resizeSpace() {
  W = space.width = window.innerWidth;
  H = space.height = window.innerHeight;
  stars = [];
  for (let i = 0; i < Math.min(220, W * H / 3500); i++) {
    stars.push({ x: Math.random() * W, y: Math.random() * H, size: Math.random() * .8 + .15, alpha: Math.random() * .5 + .15, speed: Math.random() * .2 + .05 });
  }
}
function drawSpace() {
  sctx.clearRect(0, 0, W, H);
  stars.forEach(s => {
    s.alpha += (Math.random() - .5) * .01;
    s.alpha = Math.max(.1, Math.min(.65, s.alpha));
    sctx.beginPath();
    sctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    sctx.fillStyle = `rgba(190,220,255,${s.alpha})`;
    sctx.fill();
    s.y -= s.speed * .05;
    if (s.y < 0) s.y = H;
  });
  requestAnimationFrame(drawSpace);
}
resizeSpace();
drawSpace();
window.addEventListener("resize", resizeSpace);

const core = $("core");
const ctx = core.getContext("2d");
let CW = 0, CH = 0, radius = 0, particles = [], rings = [], rotation = 0;
function resizeCore() {
  const rect = core.getBoundingClientRect();
  CW = core.width = Math.max(1, rect.width);
  CH = core.height = Math.max(1, rect.height);
  radius = Math.min(CW, CH) * .23;
  createParticles();
  createRings();
}
function createParticles() {
  particles = [];
  const count = window.innerWidth < 600 ? 900 : 1500;
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const distance = radius * Math.cbrt(Math.random());
    particles.push({ x: distance * Math.sin(phi) * Math.cos(theta), y: distance * Math.sin(phi) * Math.sin(theta), z: distance * Math.cos(phi), size: Math.random() * .65 + .18, tone: Math.random() });
  }
}
function createRings() {
  rings = [];
  const data = [
    { rx: 1.88, ry: .65, tilt: .55, speed: .004 },
    { rx: 1.58, ry: .60, tilt: -.75, speed: -.003 },
    { rx: 1.38, ry: .55, tilt: .90, speed: .0025 },
    { rx: 1.20, ry: .50, tilt: -.55, speed: -.0045 },
    { rx: 1.05, ry: .50, tilt: .25, speed: .0035 }
  ];
  data.forEach(r => rings.push({ rx: radius * r.rx, ry: radius * r.ry, tilt: r.tilt, angle: Math.random() * Math.PI, speed: r.speed }));
}
function drawCore() {
  ctx.clearRect(0, 0, CW, CH);
  const cx = CW / 2, cy = CH / 2;
  rotation += .0018;
  rings.forEach(r => {
    r.angle += r.speed;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(r.angle);
    ctx.beginPath();
    ctx.ellipse(0, 0, r.rx, r.ry, r.tilt, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(100,160,255,.10)";
    ctx.lineWidth = .7;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, r.rx, r.ry, r.tilt, 0, Math.PI * 2);
    const grad = ctx.createLinearGradient(-r.rx, 0, r.rx, 0);
    grad.addColorStop(0, "rgba(0,225,255,0)");
    grad.addColorStop(.35, "rgba(80,150,255,.28)");
    grad.addColorStop(.50, "rgba(220,240,255,.5)");
    grad.addColorStop(.70, "rgba(160,90,255,.28)");
    grad.addColorStop(1, "rgba(0,225,255,0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = .9;
    ctx.stroke();
    ctx.restore();
  });
  const sorted = particles.map(p => {
    const x = p.x * Math.cos(rotation) - p.z * Math.sin(rotation);
    const z = p.x * Math.sin(rotation) + p.z * Math.cos(rotation);
    return { x, y: p.y, z, size: p.size, tone: p.tone };
  }).sort((a, b) => a.z - b.z);
  sorted.forEach(p => {
    const perspective = 1 + p.z / (radius * 3);
    const x = cx + p.x * perspective;
    const y = cy + p.y * perspective;
    const depth = (p.z + radius) / (radius * 2);
    const alpha = .22 + depth * .48;
    const hue = p.tone < .60 ? 190 : p.tone < .90 ? 215 : 260;
    ctx.beginPath();
    ctx.arc(x, y, p.size * perspective, 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${hue},85%,72%,${alpha})`;
    ctx.fill();
  });
  requestAnimationFrame(drawCore);
}
resizeCore();
drawCore();
window.addEventListener("resize", resizeCore);

async function connectAI() {
  setConnection("CONNECTING SECURE AI");
  if (!configured()) {
    setConnection("SETUP REQUIRED", "error");
    showNotice("XEVORIN's Firebase Web settings or reCAPTCHA Enterprise site key are missing. Please check app/firebase-config.js.");
    return;
  }
  try {
    const app = initializeApp(firebaseConfig);
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true
    });
    // Let Firebase AI Logic obtain the App Check token as part of the actual request.
    // A separate forced token preflight can block the entire chat UI before a request is
    // attempted; real request failures are handled and displayed in sendMessage().
    // Firebase AI Logic can require limited-use tokens when replay protection is enabled.
    // Enabling them is safe for production and keeps the client aligned with App Check
    // replay-protection enforcement in Firebase Console.
    const ai = getAI(app, {
      backend: new GoogleAIBackend(),
      useLimitedUseAppCheckTokens: true
    });
    aiInstance = ai;
    // Keep standard text chat available even if the experimental Live API is unavailable.
    try {
      liveModelInstance = getLiveGenerativeModel(ai, {
        model: "gemini-3.1-flash-live-preview",
        systemInstruction: "You are XEVORIN, Mujahid's multilingual personal AI assistant. Speak naturally in the language the user speaks. Be concise, helpful, and honest. You can hear the user and, when the camera is enabled, analyze the visible scene. Do not claim to control the phone or other apps.",
        generationConfig: { responseModalities: [ResponseModality.AUDIO] }
      });
    } catch (liveError) {
      liveModelInstance = null;
      console.warn("XEVORIN Live Voice preview is unavailable:", liveError);
    }
    modelInstance = getGenerativeModel(ai, {
      model: "gemini-4-hydrogen",
      tools: [{ urlContext: {} }],
      systemInstruction: `You are XEVORIN, a multilingual personal AI agent and assistant created by Mujahid.
When introducing yourself or asked who created you, say naturally in the user's current language that you are Mujahid's personal AI agent/assistant. Never claim to be Mujahid.
In Bengali, a suitable introduction is: "আসসালামু আলাইকুম! আমি XEVORIN, মুজাহিদের তৈরি ব্যক্তিগত AI এজেন্ট ও AI অ্যাসিস্ট্যান্ট। আমি বিভিন্ন ভাষায় কথা বলতে ও লিখে সাহায্য করতে, আপনার দেওয়া পাবলিক ওয়েবপেজ/PDF পড়তে, কাজ সাজাতে এবং উপলব্ধ সুবিধা অনুযায়ী ফাইল ও অন্যান্য কাজে সহায়তা করতে তৈরি। অনুমতি থাকলে সমর্থিত ডিভাইস-সংক্রান্ত কাজেও সাহায্য করি। আপনি কী করতে চান বলুন—আমি সম্ভব হলে কাজটি করে ফলাফল যাচাই করে জানাব।"
If asked what you do, describe only features actually available in this web app: multilingual text chat, browser-supported speech input/output, text/image/video attachments for analysis, reading specific public web-page and PDF URLs supplied by the user, separate locally stored chat history, and a local workspace for user-managed tasks, notes, and saved memory. Saved workspace memory and open tasks may be provided as private context with each message. Live Voice and camera-frame analysis are experimental Firebase previews and require user permission. URL Context reads only specific public URLs the user supplies; it is not a general web search and does not support YouTube video URLs or pages requiring sign-in. Do not claim Google Search, cloud sync, Android device control, unrestricted app control, background autonomy, or other features not implemented in this web app.
Do not invent the creator's location, address, personal identifiers, or biography. Reply in the user's language unless asked otherwise. Be honest about limitations and distinguish completed actions from suggestions.`
    });
    chatSession = modelInstance.startChat({ history: toGeminiHistory(activeConversation().messages) });
    firebaseReady = true;
    $("setupNotice").style.display = "none";
    setConnection("AI READY · FIRST REQUEST PENDING", "ready");
  } catch (error) {
    firebaseReady = false;
    const detail = errorDetails(error);
    const appCheckFailure = /app.?check|recaptcha/i.test(detail);
    setConnection(appCheckFailure ? "APP CHECK NEEDS SETUP" : "CONNECTION ERROR", "error");
    showNotice("XEVORIN could not initialize secure AI access — " + detail + ". Verify that the reCAPTCHA Enterprise key is a score-based Web key for the exact published domain, that the same key is registered for this Firebase Web app, and that Firebase AI Logic replay-protection settings match the client.");
    console.error("XEVORIN Firebase initialization failed:", error);
  }
}

async function sendMessage() {
  const message = input.value.trim();
  if (!message && !attachedText && !attachedMediaPart) { showNotice("আগে একটি বার্তা লিখুন অথবা + বাটন থেকে ফাইল/ছবি যোগ করুন।"); input.focus(); return; }
  if (!firebaseReady || !chatSession) {
    showNotice("XEVORIN is not connected yet. Check the connection notice above before sending.");
    return;
  }
  const textBody = attachedText ? message + "\n\nAttached file (" + attachedName + "):\n" + attachedText : message;
  const displayText = textBody + (attachedMediaPart ? "\n[Media attached: " + attachedMediaName + "]" : "");
  const userMessage = displayText || "Please analyze the attached media.";
  const mediaPart = attachedMediaPart;
  addMessage("user", userMessage);
  input.value = "";
  input.style.height = "auto";
  attachedText = ""; attachedName = ""; attachedMediaPart = null; attachedMediaName = "";
  updateAttachmentLabel();
  $("send").disabled = true;
  $("typing").hidden = false;
  const reply = addMessage("ai", "");
  try {
    const workspaceContext = getWorkspaceContext();
    const baseInput = workspaceContext ? workspaceContext + "\n\nUser message:\n" + userMessage : userMessage;
    const modelInput = thinkHarderMode ? "Please reason carefully, check assumptions, and provide a thorough, accurate answer.\n\n" + baseInput : baseInput;
    const result = await chatSession.sendMessageStream(mediaPart ? [modelInput, mediaPart] : modelInput);
    let streamedAnswer = "";
    for await (const chunk of result.stream) {
      const part = chunk.text();
      if (part) {
        streamedAnswer += part;
        reply.textContent = streamedAnswer;
      }
    }
    const finalResponse = await result.response;
    const answer = finalResponse.text() || streamedAnswer || "I couldn't generate a text response.";
    const retrievedUrls = finalResponse.candidates?.[0]?.urlContextMetadata?.urlMetadata || [];
    reply.textContent = answer;
    renderRetrievedUrls(reply, retrievedUrls);
    saveConversationMessage("model", answer, retrievedUrls);
    speak(answer);
  } catch (error) {
    const details = errorDetails(error);
    const raw = (String(error?.code || "") + " " + String(error?.message || "")).toLowerCase();
    let guidance = "Check your internet connection and try again.";
    if (raw.includes("app check") || raw.includes("appcheck") || raw.includes("recaptcha") || raw.includes("permission_denied") || raw.includes("403")) {
      guidance = "Firebase App Check rejected this browser. In Google Cloud reCAPTCHA Enterprise, verify that the score-based Web key allows muj ahidmuhury-jpg.github.io (without a path); then in Firebase Console > App Check > Apps, verify that this exact key is registered for the XEVORIN Web app. Keep Firebase AI Logic protection enabled; do not expose a Gemini API key in the browser.";
      setConnection("APP CHECK NEEDS SETUP", "error");
    } else if (raw.includes("api key") || raw.includes("invalid_argument") || raw.includes("400")) {
      guidance = "Check that the Firebase web API key belongs to the XEVORIN Firebase project and is allowed for this website.";
      setConnection("FIREBASE CONFIG ERROR", "error");
    } else if (raw.includes("resource_exhausted") || raw.includes("429") || raw.includes("quota")) {
      guidance = "The AI service quota or rate limit may have been reached. Wait a little and try again.";
      setConnection("AI QUOTA / RATE LIMIT", "error");
    } else if (raw.includes("not found") || raw.includes("404") || raw.includes("model")) {
      guidance = "The selected AI model may be unavailable for this Firebase AI provider.";
      setConnection("AI MODEL ERROR", "error");
    } else {
      setConnection("AI REQUEST FAILED", "error");
    }
    const canTryLiteFallback = !mediaPart &&
      /resource_exhausted|429|quota|503|overloaded|model.*not found|404/i.test(raw) &&
      Boolean(aiInstance);
    if (canTryLiteFallback) {
      try {
        reply.textContent = "";
        fallbackModelInstance ||= getGenerativeModel(aiInstance, {
          model: "gemini-3.5-flash-lite",
          systemInstruction: "You are XEVORIN, Mujahid's multilingual personal AI assistant. Reply in the language the user uses. Be helpful, concise, and honest."
        });
        const savedMessages = activeConversation().messages;
        const fallbackHistory = toGeminiHistory(savedMessages.slice(0, -1));
        chatSession = fallbackModelInstance.startChat({ history: fallbackHistory });
        const fallbackResult = await chatSession.sendMessageStream(modelInput);
        let fallbackText = "";
        for await (const chunk of fallbackResult.stream) {
          const part = chunk.text();
          if (part) {
            fallbackText += part;
            reply.textContent = fallbackText;
          }
        }
        const fallbackResponse = await fallbackResult.response;
        const fallbackAnswer = fallbackResponse.text() || fallbackText;
        if (!fallbackAnswer.trim()) throw new Error("The lightweight fallback returned an empty response.");
        reply.textContent = fallbackAnswer;
        saveConversationMessage("model", fallbackAnswer);
        speak(fallbackAnswer);
        setConnection("AI READY · LITE FALLBACK", "ready");
        showNotice("The main AI model was temporarily unavailable. XEVORIN answered using its lightweight fallback model.");
        return;
      } catch (fallbackError) {
        console.warn("XEVORIN lightweight fallback failed:", fallbackError);
        reply.textContent = "";
      }
    }
    // A transport/security failure is not an AI answer. Remove the empty assistant
    // bubble, keep the user's message in history, and restore typed text for retry.
    reply.parentElement?.remove();
    if (message && !input.value) {
      input.value = message;
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight, 140) + "px";
    }
    showNotice(guidance + " Technical detail: " + details);
    console.error("XEVORIN AI request failed:", error);
  } finally {
    $("send").disabled = false;
    $("typing").hidden = true;
  }
}

async function stopLiveCamera() {
  if (videoFrameTimer) window.clearInterval(videoFrameTimer);
  videoFrameTimer = null; videoFrameSending = false;
  if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
  cameraStream = null;
  const video = $("livePreview"); if (video) video.srcObject = null;
  $("liveVisionPanel")?.classList.remove("open");
  const button = $("videoCall"); if (button) { button.classList.remove("active"); button.setAttribute("aria-label", "Start XEVORIN video call"); }
  const status = $("liveVisionStatus"); if (status) status.textContent = "Camera is off. Video frames are sent only while this preview is active.";
}
async function sendLiveVideoFrame() {
  if (!liveSession || !cameraStream || videoFrameSending) return;
  const video = $("livePreview");
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
  videoFrameSending = true;
  try {
    const scale = Math.min(768 / video.videoWidth, 768 / video.videoHeight, 1);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.72));
    if (!blob || !liveSession) return;
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = reject; reader.readAsDataURL(blob);
    });
    if (data) await liveSession.sendVideoRealtime({ mimeType: "image/jpeg", data });
    $("liveVisionStatus").textContent = "Live camera frames are being sent to XEVORIN at about 1 frame per second.";
  } catch (error) {
    $("liveVisionStatus").textContent = "Camera frame sending stopped: " + errorDetails(error);
    await stopLiveCamera();
  } finally { videoFrameSending = false; }
}
async function toggleLiveCamera() {
  const button = $("videoCall");
  if (cameraStream) { await stopLiveCamera(); return; }
  if (!liveSession || !liveController) { showNotice("Start Live Voice first. Live camera analysis uses the same active, microphone-enabled session."); return; }
  if (!navigator.mediaDevices?.getUserMedia) { showNotice("This browser does not support camera access."); return; }
  button.disabled = true;
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 768 }, height: { ideal: 768 } }, audio: false });
    const video = $("livePreview"); video.srcObject = cameraStream; await video.play();
    $("liveVisionPanel").classList.add("open");
    button.classList.add("active"); button.setAttribute("aria-label", "End XEVORIN video call");
    $("liveVisionStatus").textContent = "Camera is on. Frames are sent to XEVORIN at about 1 FPS while Live Voice remains active.";
    await sendLiveVideoFrame(); videoFrameTimer = window.setInterval(sendLiveVideoFrame, 1000);
  } catch (error) {
    await stopLiveCamera();
    showNotice("Camera could not start: " + errorDetails(error) + " Check camera permission and try again.");
  } finally { button.disabled = false; }
}
async function toggleLiveVoice() {
  const button = $("liveVoice");
  if (liveController) {
    await stopLiveCamera();
    button.disabled = true;
    try { await liveController.stop(); await liveSession?.close?.(); }
    catch (error) { console.warn("XEVORIN live voice stop warning:", error); }
    liveController = null; liveSession = null;
    button.classList.remove("active"); button.setAttribute("aria-label", "Start audio call with XEVORIN");
    button.disabled = false; setConnection("SECURE AI READY", "ready"); return;
  }
  if (!firebaseReady || !liveModelInstance) { showNotice("XEVORIN must finish connecting before Live Voice can start."); return; }
  button.disabled = true; setConnection("STARTING LIVE VOICE");
  try {
    liveSession = await liveModelInstance.connect();
    // Must run from this click so the browser can request microphone access and start audio playback.
    liveController = await startAudioConversation(liveSession);
    button.classList.add("active"); button.setAttribute("aria-label", "End audio call with XEVORIN");
    setConnection("LIVE VOICE ACTIVE", "ready");
  } catch (error) {
    try { await liveSession?.close?.(); } catch (_) {}
    liveController = null; liveSession = null;
    setConnection("LIVE VOICE UNAVAILABLE", "error");
    showNotice("Live Voice could not start: " + errorDetails(error) + " Check microphone permission, browser support, Firebase App Check, and try again.");
  } finally { button.disabled = false; }
}
$("liveVoice").addEventListener("click", toggleLiveVoice);

async function toggleLiveVideoCall() {
  if (liveController && cameraStream) { await toggleLiveVoice(); return; }
  if (!liveController) { await toggleLiveVoice(); if (!liveController) return; }
  await toggleLiveCamera();
}
$("videoCall").addEventListener("click", toggleLiveVideoCall);
window.addEventListener("pagehide", () => {
  try {
    if (videoFrameTimer) window.clearInterval(videoFrameTimer);
    cameraStream?.getTracks().forEach(track => track.stop());
    liveController?.stop(); liveSession?.close?.();
  } catch (_) {}
});
$("send").addEventListener("click", sendMessage);
input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); }
});
input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 140) + "px";
});
// Optional controls are wired only when present in the page.
const newChatButton = $("newChat");
const newChatDrawer = $("newChatDrawer");
const overflowToggle = $("overflowToggle"), overflowMenu = $("overflowMenu");
function closeOverflowMenu() {
  if (!overflowMenu || !overflowToggle) return;
  overflowMenu.hidden = true;
  overflowToggle.setAttribute("aria-expanded", "false");
}
overflowToggle?.addEventListener("click", () => {
  const opening = overflowMenu.hidden;
  overflowMenu.hidden = !opening;
  overflowToggle.setAttribute("aria-expanded", String(opening));
});
document.addEventListener("click", event => {
  if (!event.target.closest(".overflow-wrap")) closeOverflowMenu();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeOverflowMenu();
});
$("quickExportHistory")?.addEventListener("click", () => { closeOverflowMenu(); $("exportHistory").click(); });
$("quickExportWorkspace")?.addEventListener("click", () => { closeOverflowMenu(); $("exportWorkspace").click(); });
$("quickImportWorkspace")?.addEventListener("click", () => { closeOverflowMenu(); $("importWorkspace").click(); });
$("quickSystemStatus")?.addEventListener("click", () => { closeOverflowMenu(); $("capabilityToggle").click(); });
$("quickInstall")?.addEventListener("click", () => { closeOverflowMenu(); $("installXEVORIN").click(); });
let deferredInstallPrompt = null;
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  $("installXEVORIN").hidden = false;
  $("quickInstall").hidden = false;
});
$("installXEVORIN")?.addEventListener("click", async () => {
  if (!deferredInstallPrompt) {
    showNotice("To install XEVORIN, open your browser menu and choose Add to Home screen or Install app.");
    return;
  }
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  $("installXEVORIN").hidden = true;
  $("quickInstall").hidden = true;
});
const menuToggle = $("menuToggle"), novaDrawer = $("novaDrawer"), drawerScrim = $("drawerScrim");
function closeXEVORIN(drawerCloseButton = false) {
  novaDrawer.classList.remove("open"); novaDrawer.setAttribute("aria-hidden", "true");
  drawerScrim.hidden = true; menuToggle.setAttribute("aria-expanded", "false");
}
function openXEVORIN() {
  novaDrawer.classList.add("open"); novaDrawer.setAttribute("aria-hidden", "false");
  drawerScrim.hidden = false; menuToggle.setAttribute("aria-expanded", "true");
}
menuToggle.addEventListener("click", () => novaDrawer.classList.contains("open") ? closeXEVORIN() : openXEVORIN());

$("drawerSearch")?.addEventListener("click", () => {
  closeXEVORIN();
  $("historyPanel").classList.add("open");
  $("historyToggle").setAttribute("aria-expanded", "true");
  $("historySearch").focus();
});
$("drawerImages")?.addEventListener("click", () => {
  closeXEVORIN();
  $("mediaInput").click();
});
$("drawerLibrary")?.addEventListener("click", () => {
  closeXEVORIN();
  showNotice("Library is not connected to cloud storage yet. Files you attach are used for the current chat only; workspace notes and files remain on this device.");
});
$("drawerCustomize")?.addEventListener("click", () => {
  closeXEVORIN();
  showNotice("XEVORIN currently keeps its original animated deep-space theme. Additional appearance controls are not connected yet.");
});
$("drawerRemote")?.addEventListener("click", () => {
  closeXEVORIN();
  showNotice("Remote device control is not available yet. XEVORIN will not claim to control another phone or computer until a secure device connection is implemented.");
});
$("cameraAttach")?.addEventListener("click", () => {
  closeAttachMenu();
  const mediaInput = $("mediaInput");
  mediaInput.setAttribute("capture", "environment");
  mediaInput.click();
});
$("pluginsAttach")?.addEventListener("click", () => {
  closeAttachMenu();
  showNotice("No external plugins are connected to this XEVORIN build yet. Plugin actions are shown here as a planned integration, not an active service.");
});
$("thinkHarder")?.addEventListener("click", () => {
  thinkHarderMode = !thinkHarderMode;
  $("thinkHarder").setAttribute("aria-pressed", String(thinkHarderMode));
  closeAttachMenu();
  showNotice(thinkHarderMode ? "Think harder is on for the next messages. XEVORIN will be asked to reason more carefully." : "Think harder is off.");
});

$("menuClose").addEventListener("click", () => closeXEVORIN(true));
drawerScrim.addEventListener("click", () => closeXEVORIN());
document.addEventListener("keydown", event => { if (event.key === "Escape") closeXEVORIN(); });
$("drawerExportHistory").addEventListener("click", () => $("exportHistory").click());
$("drawerExportWorkspace").addEventListener("click", () => $("exportWorkspace").click());
$("drawerImportWorkspace").addEventListener("click", () => $("importWorkspace").click());
if (newChatButton) newChatButton.addEventListener("click", () => { startNewConversation(); $("workspacePanel").classList.remove("open"); closeXEVORIN(); });
if (newChatDrawer) newChatDrawer.addEventListener("click", () => { startNewConversation(); closeXEVORIN(); });
$("historySearch").addEventListener("input", renderHistory);
$("historyToggle").addEventListener("click", () => {
  const open = $("historyPanel").classList.toggle("open");
  $("historyToggle").setAttribute("aria-expanded", String(open));
  $("historyToggle").classList.toggle("selected", open);
});
$("exportHistory").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), conversations }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = "nova-chat-history.json"; link.click(); URL.revokeObjectURL(url);
});
restoreConversationView();
const speakToggleButton = $("speakToggle");
if (speakToggleButton) speakToggleButton.addEventListener("click", () => {
  speechEnabled = !speechEnabled;
  speakToggleButton.textContent = speechEnabled ? "🔊 Voice" : "🔇 Voice";
  if (!speechEnabled && "speechSynthesis" in window) speechSynthesis.cancel();
});
function updateAttachmentLabel() {
  $("fileName").textContent = [attachedName, attachedMediaName].filter(Boolean).join(" + ");
}
const attachMenuToggle = $("attachMenuToggle");
const attachMenu = $("attachMenu");
function closeAttachMenu() {
  attachMenu.hidden = true;
  attachMenuToggle.setAttribute("aria-expanded", "false");
}
attachMenuToggle.addEventListener("click", () => {
  const opening = attachMenu.hidden;
  attachMenu.hidden = !opening;
  attachMenuToggle.setAttribute("aria-expanded", String(opening));
});
document.addEventListener("click", event => {
  if (!event.target.closest(".attach-menu-wrap")) closeAttachMenu();
});
document.addEventListener("keydown", event => { if (event.key === "Escape") closeAttachMenu(); });
$("attach").addEventListener("click", () => { closeAttachMenu(); $("fileInput").click(); });
$("fileInput").addEventListener("change", async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (file.size > 500000) {
    showNotice("Please choose a text file smaller than 500 KB.");
    event.target.value = "";
    return;
  }
  attachedText = await file.text();
  attachedName = file.name;
  updateAttachmentLabel();
  event.target.value = "";
});
$("mediaAttach").addEventListener("click", () => { closeAttachMenu(); $("mediaInput").click(); });
$("mediaInput").addEventListener("change", async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  const supported = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"];
  if (!supported.includes(file.type)) {
    showNotice("Choose a JPG, PNG, WebP, MP4, or WebM file.");
    event.target.value = "";
    return;
  }
  if (file.size > 12000000) {
    showNotice("Choose an image or video smaller than 12 MB to stay within the model request limit.");
    event.target.value = "";
    return;
  }
  try {
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    attachedMediaPart = { inlineData: { data, mimeType: file.type } };
    attachedMediaName = file.name;
    updateAttachmentLabel();
  } catch (error) {
    showNotice("The selected media could not be read: " + errorDetails(error));
  } finally { event.target.value = ""; event.target.removeAttribute("capture"); }
});
document.querySelectorAll("[data-prompt]").forEach(button => button.addEventListener("click", () => {
  input.value = button.dataset.prompt;
  input.focus();
}));
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = selectedSpeechLanguage();
  recognition.onstart = () => showNotice("Listening in " + selectedSpeechLanguage() + "… speak now. Your message will be sent automatically.");
  recognition.onend = () => {
    if ($("setupNotice").textContent.startsWith("Listening")) $("setupNotice").style.display = "none";
  };
  recognition.onresult = event => {
    const transcript = event.results?.[0]?.[0]?.transcript?.trim() || "";
    if (!transcript) {
      showNotice("No speech was recognized. Choose the correct language and try again.");
      return;
    }
    input.value = transcript;
    input.dispatchEvent(new Event("input"));
    input.focus();
    $("setupNotice").style.display = "none";
    sendMessage();
  };
  recognition.onerror = event => showNotice("Microphone input failed: " + (event.error || "speech recognition error") + ". Check browser microphone permission and the selected voice language, then try again.");
  $("mic").addEventListener("click", () => {
    try {
      recognition.lang = selectedSpeechLanguage();
      recognition.start();
    } catch (error) {
      showNotice("Microphone could not start: " + errorDetails(error) + ". Try again after checking microphone permission.");
    }
  });
} else {
  $("mic").addEventListener("click", () => addMessage("ai", "Speech recognition is not supported by this browser. Try Chrome or type your message."));
}

let pendingAgentPlan = null;
const plannerStatus = $("agentPlanStatus");
const plannerPreview = $("agentPlanPreview");
const approvePlanButton = $("approveAgentPlan");
$("createAgentPlan").addEventListener("click", async () => {
  const goal = $("agentGoal").value.trim();
  if (!goal) { plannerStatus.textContent = "Describe your goal first."; return; }
  if (!firebaseReady || !modelInstance) { plannerStatus.textContent = "XEVORIN AI is not connected yet."; return; }
  const createButton = $("createAgentPlan");
  createButton.disabled = true; approvePlanButton.hidden = true;
  plannerPreview.hidden = true; plannerPreview.replaceChildren(); pendingAgentPlan = null;
  plannerStatus.textContent = "XEVORIN is breaking your goal into practical steps…";
  try {
    const prompt = `Create a practical, safe, beginner-friendly checklist for this goal: ${goal}
Return ONLY valid JSON with this exact shape: {"title":"short plan title","steps":["one actionable step","next step"]}.
Use 3 to 10 concise steps, maximum 12. Do not claim to perform any step. Do not include dangerous, illegal, financial transactions, account changes, or irreversible actions as automatic tasks; frame sensitive actions as user-reviewed steps. Keep each step under 180 characters.`;
    const result = await modelInstance.generateContent(prompt);
    const plan = parseAgentPlan(result.response.text());
    pendingAgentPlan = plan;
    const heading = document.createElement("h4"); heading.textContent = plan.title; plannerPreview.append(heading);
    const list = document.createElement("ol");
    plan.steps.forEach(step => { const item = document.createElement("li"); item.textContent = step; list.append(item); });
    plannerPreview.append(list); plannerPreview.hidden = false;
    approvePlanButton.hidden = false;
    plannerStatus.textContent = "Draft ready. Review every step before adding it to your local task list.";
  } catch (error) {
    plannerStatus.textContent = "Could not create a plan: " + errorDetails(error);
    console.error("XEVORIN agent planner failed:", error);
  } finally { createButton.disabled = false; }
});
approvePlanButton.addEventListener("click", () => {
  if (!pendingAgentPlan) return;
  try {
    const saved = JSON.parse(localStorage.getItem("nova.workspace.v1") || "{}");
    const tasks = Array.isArray(saved.tasks) ? saved.tasks : [];
    const now = Date.now();
    const additions = pendingAgentPlan.steps.map((title, index) => ({
      id: crypto.randomUUID(), title, due: "", done: false, notified: false,
      created: now + index, source: "user-approved-agent-plan", planTitle: pendingAgentPlan.title
    }));
    localStorage.setItem("nova.workspace.v1", JSON.stringify({
      tasks: [...additions, ...tasks].slice(0, 500),
      notes: Array.isArray(saved.notes) ? saved.notes : [],
      memories: Array.isArray(saved.memories) ? saved.memories : []
    }));
    window.dispatchEvent(new Event("nova:workspace-updated"));
    plannerStatus.textContent = additions.length + " approved steps added to your local task list.";
    pendingAgentPlan = null; approvePlanButton.hidden = true;
  } catch (error) { plannerStatus.textContent = "Could not save the plan: " + errorDetails(error); }
});
connectAI();
