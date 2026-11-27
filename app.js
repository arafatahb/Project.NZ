const $ = (selector) => document.querySelector(selector);

const chatLog = $("#chatLog");
const chatForm = $("#chatForm");
const chatInput = $("#chatInput");
const menu = $("#sideMenu");
const menuBtn = $("#menuBtn");
const chatSection = $("#chatSection");
const aboutSection = $("#aboutSection");

function nowLabel() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function addMessage(role, text, save = true) {
  const article = document.createElement("article");
  article.className = `message ${role === "user" ? "user-message" : "assistant-message"}`;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "YOU" : "NZ";

  const content = document.createElement("div");
  content.className = "message-content";

  const name = document.createElement("span");
  name.className = "message-name";
  name.textContent = role === "user" ? "YOU" : "NZ · LOCAL ASSISTANT";

  const paragraph = document.createElement("p");
  paragraph.textContent = text; // textContent prevents user messages being interpreted as HTML.

  const time = document.createElement("time");
  time.textContent = nowLabel();

  content.append(name, paragraph, time);
  article.append(avatar, content);
  chatLog.append(article);
  chatLog.scrollTop = chatLog.scrollHeight;

  if (save) saveConversation();
}

function getLocalReply(message) {
  const q = message.toLowerCase().trim();

  if (["help", "what can you do?", "what can you do"].includes(q)) {
    return "In this first build I can answer a few local commands:\n• help — show this guide\n• system status — check this build\n• what time is it — show your device time\n• date — show today's date\n\nI am not connected to an online AI model yet. That comes in Part 2.";
  }
  if (q.includes("system status") || q === "status") {
    return `PROJECT NZ build 0.1.0\nInterface: operational\nMode: local demo\nNetwork: ${navigator.onLine ? "online" : "offline"}\nSaved chat: browser local storage\nAI API: not connected\nVoice and camera: not implemented yet`;
  }
  if (q.includes("what time") || q === "time") {
    return `Your device time is ${new Date().toLocaleTimeString()}.`;
  }
  if (q === "date" || q.includes("today's date") || q.includes("todays date")) {
    return `Your device date is ${new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}.`;
  }
  if (q.includes("hello") || q === "hi" || q.startsWith("hey")) {
    return "Hello. NZ local interface is ready. Type “help” to see the commands available in this build.";
  }
  return "I received your message, but this build does not have an AI model connected yet. For now, try “help”, “system status”, “what time is it” or “date”. In Part 2 we will connect an AI brain without making the interface depend on one provider.";
}

function saveConversation() {
  const entries = [...chatLog.querySelectorAll(".message")].map((node) => ({
    role: node.classList.contains("user-message") ? "user" : "assistant",
    text: node.querySelector("p")?.textContent || ""
  }));
  try {
    localStorage.setItem("nz_part1_chat", JSON.stringify(entries.slice(-60)));
  } catch (error) {
    console.warn("Could not save chat locally:", error);
  }
}

function loadConversation() {
  try {
    const saved = JSON.parse(localStorage.getItem("nz_part1_chat") || "[]");
    if (!Array.isArray(saved) || saved.length === 0) return;
    chatLog.replaceChildren();
    saved.forEach((item) => {
      if (item && ["user", "assistant"].includes(item.role) && typeof item.text === "string") {
        addMessage(item.role, item.text, false);
      }
    });
  } catch (error) {
    console.warn("Saved conversation could not be loaded:", error);
  }
}

function sendMessage(text) {
  const clean = text.trim();
  if (!clean) return;
  addMessage("user", clean);
  addMessage("assistant", getLocalReply(clean));
}

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(chatInput.value);
  chatInput.value = "";
  chatInput.focus();
});

document.querySelectorAll(".prompt-chip").forEach((button) => {
  button.addEventListener("click", () => sendMessage(button.dataset.prompt || ""));
});

function showView(view) {
  const showAbout = view === "about";
  aboutSection.hidden = !showAbout;
  chatSection.hidden = showAbout;
  if (view === "chat") {
    chatSection.hidden = false;
    chatSection.scrollIntoView({ behavior: "smooth", block: "start" });
    chatInput.focus();
  } else if (showAbout) {
    aboutSection.scrollIntoView({ behavior: "smooth", block: "start" });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  menu.hidden = true;
  menuBtn.setAttribute("aria-expanded", "false");
}

$("#startChatBtn").addEventListener("click", () => showView("chat"));
$("#aboutBtn").addEventListener("click", () => showView("about"));
$("#backHomeBtn").addEventListener("click", () => showView("home"));
menuBtn.addEventListener("click", () => {
  menu.hidden = !menu.hidden;
  menuBtn.setAttribute("aria-expanded", String(!menu.hidden));
});
menu.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.view));
});
$("#clearChatBtn").addEventListener("click", () => {
  if (!confirm("Clear the saved PROJECT NZ conversation on this browser?")) return;
  localStorage.removeItem("nz_part1_chat");
  chatLog.replaceChildren();
  addMessage("assistant", "Conversation cleared. NZ local interface is ready.");
  menu.hidden = true;
  menuBtn.setAttribute("aria-expanded", "false");
});

function updateNetworkState() {
  $("#networkState").textContent = navigator.onLine ? "Online" : "Offline";
}
window.addEventListener("online", updateNetworkState);
window.addEventListener("offline", updateNetworkState);
updateNetworkState();
loadConversation();

// PWA install prompt: shown only when the browser says installation is available.
let deferredInstallPrompt = null;
const installBtn = $("#installBtn");
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installBtn.hidden = false;
});
installBtn.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installBtn.hidden = true;
});
window.addEventListener("appinstalled", () => {
  installBtn.hidden = true;
  addMessage("assistant", "PROJECT NZ has been installed on this device.");
});

// Service workers require HTTPS or localhost. GitHub Pages provides HTTPS.
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("Service worker registration failed:", error);
    });
  });
}
