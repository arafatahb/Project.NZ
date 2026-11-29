const $ = (selector) => document.querySelector(selector);

const chatLog = $("#chatLog");
const chatForm = $("#chatForm");
const chatInput = $("#chatInput");
const menu = $("#sideMenu");
const menuBtn = $("#menuBtn");
const chatSection = $("#chatSection");
const aboutSection = $("#aboutSection");
const AI_ENDPOINT = String(window.NZ_CONFIG?.AI_ENDPOINT || "").trim();
// PROJECT NZ — Conversation Memory
let conversationMessages = [];

const MAX_HISTORY_MESSAGES = 20;

const NZ_SYSTEM_PROMPT = {
  role: "system",
  content: "You are NZ, an intelligent assistant developed by Arafat. Remember the conversation context provided in the messages and use it to answer follow-up questions accurately."
};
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
  name.textContent = role === "user" ? "YOU" : (AI_ENDPOINT ? "NZ · AI ASSISTANT" : "NZ · LOCAL ASSISTANT");

  const paragraph = document.createElement("p");
  paragraph.textContent = text;

  const time = document.createElement("time");
  time.textContent = nowLabel();

  content.append(name, paragraph, time);
  article.append(avatar, content);
  chatLog.append(article);
  chatLog.scrollTop = chatLog.scrollHeight;

  if (save) saveConversation();
  return article;
}

function getLocalReply(message) {
  const q = message.toLowerCase().trim();

  if (["help", "what can you do?", "what can you do"].includes(q)) {
    return "Available local commands:\n• help — show this guide\n• system status — check this build\n• what time is it — show your device time\n• date — show today's date\n\nWhen the secure AI gateway is configured and online, I can also answer general questions.";
  }
  if (q.includes("system status") || q === "status") {
    return `PROJECT NZ build 0.2.0\nInterface: operational\nMode: ${AI_ENDPOINT && navigator.onLine ? "AI gateway configured" : "local mode"}\nNetwork: ${navigator.onLine ? "online" : "offline"}\nSaved chat: browser local storage\nAI endpoint: ${AI_ENDPOINT ? "configured" : "not configured"}\nOffline commands: available`;
  }
  if (q.includes("what time") || q === "time") {
    return `Your device time is ${new Date().toLocaleTimeString()}.`;
  }
  if (q === "date" || q.includes("today's date") || q.includes("todays date")) {
    return `Your device date is ${new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}.`;
  }
  if (q.includes("hello") || q === "hi" || q.startsWith("hey")) {
    return "Hello. PROJECT NZ is ready. You can speak with me in English or বাংলা when the AI connection is available.";
  }
  return "NZ is currently in local mode. Connect the secure AI gateway while online to enable general AI conversations. Your built-in commands still work offline.";
}

function isLocalCommand(message) {
  const q = message.toLowerCase().trim();
  return ["help", "what can you do?", "what can you do", "status", "system status", "time", "date",
    "what time is it", "hello", "hi"].includes(q) ||
    q.includes("system status") || q.includes("what time") ||
    q.includes("today's date") || q.includes("todays date");
}


function saveConversation() {
  const entries = [...chatLog.querySelectorAll(".message")].map((node) => ({
    role: node.classList.contains("user-message") ? "user" : "assistant",
    text: node.querySelector("p")?.textContent || ""
  }));

  try {
    // Save visible chat history.
    localStorage.setItem(
      "nz_part1_chat",
      JSON.stringify(entries.slice(-60))
    );

    // Save AI conversation memory separately.
    localStorage.setItem(
      "nz_conversation_memory",
      JSON.stringify(conversationMessages)
    );

  } catch (error) {
    console.warn("Could not save chat locally:", error);
  }
}

function loadConversation() {
  try {
    // Restore visible chat history.
    const saved = JSON.parse(
      localStorage.getItem("nz_part1_chat") || "[]"
    );

    if (Array.isArray(saved)) {
      chatLog.replaceChildren();

      saved.forEach((item) => {
        if (
          item &&
          ["user", "assistant"].includes(item.role) &&
          typeof item.text === "string"
        ) {
          addMessage(item.role, item.text, false);
        }
      });
    }

    // Restore AI conversation memory.
    const savedMemory = JSON.parse(
      localStorage.getItem("nz_conversation_memory") || "[]"
    );

    if (Array.isArray(savedMemory)) {
      conversationMessages = savedMemory
        .filter((item) =>
          item &&
          ["user", "assistant"].includes(item.role) &&
          typeof item.content === "string" &&
          item.content.trim()
        )
        .slice(-MAX_HISTORY_MESSAGES);
    }

    chatLog.scrollTop = chatLog.scrollHeight;

  } catch (error) {
    console.warn(
      "Saved conversation could not be loaded:",
      error
    );

    conversationMessages = [];
  }
}

const NZ_CONFIG = {
  AI_ENDPOINT:
    "https://nz-ai-gateway.arafathossainur.workers.dev"
};


async function askNZ(message) {
  // Build the conversation context.
  const messages = [
    NZ_SYSTEM_PROMPT,
    ...conversationMessages.slice(-MAX_HISTORY_MESSAGES),
    {
      role: "user",
      content: message
    }
  ];

  const response = await fetch(
    NZ_CONFIG.AI_ENDPOINT,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages
      })
    }
  );

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("NZ gateway returned invalid JSON.");
  }

  if (!response.ok || !data.success) {
    throw new Error(
      data.error || `Gateway error: ${response.status}`
    );
  }

  const reply = data.reply;

  if (typeof reply !== "string" || !reply.trim()) {
    throw new Error("NZ received an empty response.");
  }

  // Save both sides of the conversation.
  conversationMessages.push(
    {
      role: "user",
      content: message
    },
    {
      role: "assistant",
      content: reply
    }
  );

  // Keep only the latest 20 conversation messages.
  conversationMessages = conversationMessages.slice(
    -MAX_HISTORY_MESSAGES
  );

  return reply;
}


async function sendMessage(text) {
  const clean = text.trim().slice(0, 500);
  if (!clean) return;
  addMessage("user", clean);

  if (!AI_ENDPOINT || !navigator.onLine || isLocalCommand(clean)) {
    addMessage("assistant", getLocalReply(clean));
    return;
  }

  const pending = addMessage("assistant", "Thinking…", false);
  const paragraph = pending.querySelector("p");
  try {
    const reply = await askNZ(clean);
    paragraph.textContent = reply;
  } catch (error) {
    console.error("NZ AI request failed:", error);
    paragraph.textContent = `I couldn't reach the AI service. ${error.message || "Please check your connection and Worker configuration."}\n\nYour local commands remain available.`;
  }
  saveConversation();
  chatLog.scrollTop = chatLog.scrollHeight;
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
  const mode = $("#connectionMode");
  if (mode) mode.innerHTML = `<i></i> ${AI_ENDPOINT && navigator.onLine ? "AI READY" : "LOCAL MODE"}`;
}
window.addEventListener("online", updateNetworkState);
window.addEventListener("offline", updateNetworkState);
updateNetworkState();
loadConversation();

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

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("Service worker registration failed:", error);
    });
  });
}
