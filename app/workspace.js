const KEY = "nova.workspace.v1";
const $ = id => document.getElementById(id);
const empty = { tasks: [], notes: [], memories: [] };
let data = load();
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    return saved && typeof saved === "object" ? {
      tasks: Array.isArray(saved.tasks) ? saved.tasks : [],
      notes: Array.isArray(saved.notes) ? saved.notes : [],
      memories: Array.isArray(saved.memories) ? saved.memories : []
    } : structuredClone(empty);
  } catch { return structuredClone(empty); }
}
function save(message = "Saved on this device.") {
  try { localStorage.setItem(KEY, JSON.stringify(data)); status(message); }
  catch { status("Storage is full or unavailable. Export your data and free some browser storage."); }
}
function status(message) { $("workspaceStatus").textContent = message; }
function safeDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}
function makeItem(text, detail, checked, onToggle, onEdit, onDelete) {
  const row = document.createElement("div"); row.className = "workspace-item";
  if (onToggle) {
    const check = document.createElement("input"); check.type = "checkbox"; check.checked = Boolean(checked);
    check.setAttribute("aria-label", "Mark task complete"); check.addEventListener("change", () => onToggle(check.checked)); row.append(check);
  }
  const content = document.createElement("span"); content.textContent = text;
  if (detail) { const small = document.createElement("small"); small.textContent = detail; content.append(small); }
  if (onEdit) {
    const edit = document.createElement("button"); edit.className = "workspace-action"; edit.type = "button"; edit.textContent = "Edit";
    edit.setAttribute("aria-label", "Edit " + text.slice(0, 40)); edit.addEventListener("click", onEdit); row.append(content, edit);
  } else row.append(content);
  const del = document.createElement("button"); del.className = "workspace-action"; del.type = "button"; del.textContent = "Delete"; del.setAttribute("aria-label", "Delete " + text.slice(0, 40)); del.addEventListener("click", onDelete);
  row.append(del); return row;
}
function render() {
  const tasks = $("taskList"), notes = $("noteList"), memories = $("memoryList");
  tasks.replaceChildren(); notes.replaceChildren(); memories.replaceChildren();
  if (!data.tasks.length) tasks.textContent = "No tasks yet.";
  data.tasks.forEach(task => tasks.append(makeItem(task.title, task.due ? "Reminder: " + safeDate(task.due) : "", task.done,
    done => { task.done = done; save(); render(); }, () => { const title = prompt("Edit task", task.title); if (title === null) return; if (!title.trim()) { status("Task title cannot be empty."); return; } task.title = title.trim().slice(0,180); save("Task updated."); render(); }, () => { data.tasks = data.tasks.filter(x => x.id !== task.id); save("Task deleted."); render(); })));
  if (!data.notes.length) notes.textContent = "No saved notes yet.";
  data.notes.forEach(note => notes.append(makeItem(note.text, new Date(note.created).toLocaleString(), false, null, () => { const text = prompt("Edit note", note.text); if (text === null) return; if (!text.trim()) { status("Note cannot be empty."); return; } note.text = text.trim().slice(0,10000); save("Note updated."); render(); },
    () => { data.notes = data.notes.filter(x => x.id !== note.id); save("Note deleted."); render(); })));
  if (!data.memories.length) memories.textContent = "No saved memories yet.";
  data.memories.forEach(memory => memories.append(makeItem(memory.text, "Saved " + new Date(memory.created).toLocaleString(), false, null, () => { const text = prompt("Edit saved memory", memory.text); if (text === null) return; if (!text.trim()) { status("Memory cannot be empty."); return; } memory.text = text.trim().slice(0,500); save("Memory updated."); render(); },
    () => { data.memories = data.memories.filter(x => x.id !== memory.id); save("Memory deleted."); render(); })));
}
$("workspaceToggle").addEventListener("click", () => {
  const panel = $("workspacePanel");
  const open = !panel.classList.contains("open");
  panel.classList.toggle("open", open);
  $("workspaceToggle").setAttribute("aria-expanded", String(open));
  $("workspaceToggle").classList.toggle("selected", open);
  const drawer = $("novaDrawer"), scrim = $("drawerScrim"), menu = $("menuToggle");
  drawer?.classList.remove("open");
  if (drawer) drawer.setAttribute("aria-hidden", "true");
  if (scrim) scrim.hidden = true;
  menu?.setAttribute("aria-expanded", "false");
  if (open) panel.scrollIntoView({ behavior: "smooth", block: "start" });
});
$("addTask").addEventListener("click", () => {
  const title = $("taskTitle").value.trim(); if (!title) { status("Write a task first."); return; }
  const due = $("taskDue").value ? new Date($("taskDue").value).toISOString() : "";
  if (due && new Date(due).getTime() < Date.now()) { status("Choose a future reminder time."); return; }
  data.tasks.unshift({ id: crypto.randomUUID(), title, due, done: false, notified: false });
  $("taskTitle").value = ""; $("taskDue").value = ""; save("Task added."); render();
});
$("saveNote").addEventListener("click", () => {
  const value = $("noteText").value.trim(); if (!value) { status("Write a note first."); return; }
  data.notes.unshift({ id: crypto.randomUUID(), text: value, created: Date.now() });
  $("noteText").value = ""; save("Note saved."); render();
});
$("clearMemories").addEventListener("click", () => {
  if (!data.memories.length) { status("There are no saved memories to clear."); return; }
  if (!confirm("Delete all saved memories from this device? This cannot be undone unless you have a backup.")) return;
  data.memories = []; save("All saved memories cleared from this device."); render();
});
$("saveMemory").addEventListener("click", () => {
  const value = $("memoryText").value.trim(); if (!value) { status("Write a memory first."); return; }
  data.memories.unshift({ id: crypto.randomUUID(), text: value, created: Date.now() });
  $("memoryText").value = ""; save("Memory saved locally."); render();
});
$("enableNotices").addEventListener("click", async () => {
  if (!("Notification" in window)) { status("This browser does not support notifications."); return; }
  const permission = await Notification.requestPermission();
  status(permission === "granted" ? "Notifications enabled. Reminders require this page to stay open." : "Notification permission was not granted.");
});
function mergeBackupRecords(current, incoming, kind) {
  const merged = new Map(current.map(item => [item.id, item]));
  incoming.slice(-500).forEach(item => {
    if (!item || typeof item.id !== "string") return;
    if (kind === "tasks" && typeof item.title === "string") merged.set(item.id, { id: item.id, title: item.title.slice(0, 180), due: typeof item.due === "string" ? item.due : "", done: Boolean(item.done), notified: Boolean(item.notified) });
    if (kind === "notes" && typeof item.text === "string") merged.set(item.id, { id: item.id, text: item.text.slice(0, 10000), created: Number(item.created) || Date.now() });
    if (kind === "memories" && typeof item.text === "string") merged.set(item.id, { id: item.id, text: item.text.slice(0, 500), created: Number(item.created) || Date.now() });
  });
  return Array.from(merged.values()).slice(-500);
}
$("importWorkspace").addEventListener("click", () => $("workspaceImportFile").click());
$("workspaceImportFile").addEventListener("change", async event => {
  const file = event.target.files?.[0]; if (!file) return;
  try {
    if (file.size > 2000000) throw new Error("Backup must be smaller than 2 MB.");
    const backup = JSON.parse(await file.text());
    if (!backup || !Array.isArray(backup.tasks) || !Array.isArray(backup.notes) || !Array.isArray(backup.memories)) throw new Error("This is not a valid NOVA workspace backup.");
    data.tasks = mergeBackupRecords(data.tasks, backup.tasks, "tasks");
    data.notes = mergeBackupRecords(data.notes, backup.notes, "notes");
    data.memories = mergeBackupRecords(data.memories, backup.memories, "memories");
    save("Backup imported and merged on this device."); render();
  } catch (error) { status("Backup import failed: " + error.message); }
  finally { event.target.value = ""; }
});
$("exportWorkspace").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), ...data }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = "nova-workspace-backup.json"; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  status("Workspace backup exported.");
});
$("openWorkspaceFile").addEventListener("click", () => $("workspaceFileInput").click());
$("workspaceFileInput").addEventListener("change", async event => {
  const file = event.target.files?.[0]; if (!file) return;
  if (file.size > 500000) { status("Choose a file smaller than 500 KB."); event.target.value = ""; return; }
  $("workspaceFileName").value = file.name;
  $("workspaceFileContent").value = await file.text();
  status("File opened in the editor. Download it to save your changes.");
  event.target.value = "";
});
$("downloadWorkspaceFile").addEventListener("click", () => {
  const rawName = $("workspaceFileName").value.trim() || "nova-note.txt";
  const invalidNameChars = '< >:"/|?*'.replace(" ", "") + String.fromCharCode(92);
  const fileName = Array.from(rawName, char => invalidNameChars.includes(char) ? "_" : char).join("").slice(0, 100);
  const content = $("workspaceFileContent").value;
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = fileName; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  status("File downloaded to your device.");
});
function checkReminders() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const now = Date.now(); let changed = false;
  for (const task of data.tasks) {
    if (!task.done && task.due && !task.notified && new Date(task.due).getTime() <= now) {
      try { new Notification("NOVA reminder", { body: task.title }); }
      catch { status("Reminder due: " + task.title); }
      task.notified = true; changed = true;
    }
  }
  if (changed) save("Reminder delivered.");
}
render(); window.addEventListener("nova:workspace-updated", () => { data = load(); render(); status("Approved AI plan tasks are now in your workspace."); }); checkReminders(); window.setInterval(checkReminders, 30000);
