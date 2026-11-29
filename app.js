/**
 * PROJECT NZ — FRONTEND APPLICATION
 * Build: 0.5.0
 * Feature: Conversation Memory + AI Streaming
 * AI Model: @cf/zai-org/glm-4.7-flash
 */

const $ = (selector) => document.querySelector(selector);

const chatLog = $("#chatLog");
const chatForm = $("#chatForm");
const chatInput = $("#chatInput");
const menu = $("#sideMenu");
const menuBtn = $("#menuBtn");
const chatSection = $("#chatSection");
const aboutSection = $("#aboutSection");

const AI_ENDPOINT = String(
  window.NZ_CONFIG?.AI_ENDPOINT ||
  "https://nz-ai-gateway.arafathossainur.workers.dev"
).trim();

const NZ_CONFIG = {
  AI_ENDPOINT
};

// ==========================================
// 1. CONVERSATION MEMORY
// ==========================================

let conversationMessages = [];

const MAX_HISTORY_MESSAGES = 20;

const NZ_SYSTEM_PROMPT = {
  role: "system",
  content:
    "You are NZ, an intelligent assistant developed by Arafat. " +
    "Remember the conversation context provided in the messages " +
    "and use it to answer follow-up questions accurately."
};

// ==========================================
// 2. TIME LABEL
// ==========================================

function nowLabel() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });
}

// ==========================================
// 3. ADD CHAT MESSAGE
// ==========================================

function addMessage(role, text, save = true) {
  const article = document.createElement("article");

  article.className =
    `message ${role === "user" ? "user-message" : "assistant-message"}`;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "YOU" : "NZ";

  const content = document.createElement("div");
  content.className = "message-content";

  const name = document.createElement("span");
  name.className = "message-name";

  name.textContent =
    role === "user"
      ? "YOU"
      : AI_ENDPOINT
        ? "NZ · AI ASSISTANT"
        : "NZ · LOCAL ASSISTANT";

  const paragraph = document.createElement("p");
  paragraph.textContent = text;

  const time = document.createElement("time");
  time.textContent = nowLabel();

  content.append(name, paragraph, time);
  article.append(avatar, content);

  chatLog.append(article);
  chatLog.scrollTop = chatLog.scrollHeight;

  if (save) {
    saveConversation();
  }

  return article;
}

// ==========================================
// 4. LOCAL COMMANDS
// ==========================================

function getLocalReply(message) {
  const q = message.toLowerCase().trim();

  if (
    ["help", "what can you do?", "what can you do"].includes(q)
  ) {
    return (
      "Available local commands:\n" +
      "• help — show this guide\n" +
      "• system status — check this build\n" +
      "• what time is it — show your device time\n" +
      "• date — show today's date\n\n" +
      "When the AI gateway is online, I can also answer general questions."
    );
  }

  if (q.includes("system status") || q === "status") {
    return (
      "PROJECT NZ build 0.5.0\n" +
      "Interface: operational\n" +
      `Mode: ${AI_ENDPOINT && navigator.onLine ? "AI gateway configured" : "local mode"}\n` +
      `Network: ${navigator.onLine ? "online" : "offline"}\n` +
      "Saved chat: browser local storage\n" +
      `AI endpoint: ${AI_ENDPOINT ? "configured" : "not configured"}\n` +
      "Offline commands: available"
    );
  }

  if (q.includes("what time") || q === "time") {
    return `Your device time is ${new Date().toLocaleTimeString()}.`;
  }

  if (
    q === "date" ||
    q.includes("today's date") ||
    q.includes("todays date")
  ) {
    return (
      "Your device date is " +
      new Date().toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
      })
    );
  }

  if (q.includes("hello") || q === "hi" || q.startsWith("hey")) {
    return (
      "Hello. PROJECT NZ is ready. " +
      "You can speak with me in English or বাংলা."
    );
  }

  return (
    "NZ is currently in local mode. " +
    "Connect the secure AI gateway while online to enable general AI conversations. " +
    "Your built-in commands still work offline."
  );
}

function isLocalCommand(message) {
  const q = message.toLowerCase().trim();

  return (
    [
      "help",
      "what can you do?",
      "what can you do",
      "status",
      "system status",
      "time",
      "date",
      "what time is it",
      "hello",
      "hi"
    ].includes(q) ||
    q.includes("system status") ||
    q.includes("what time") ||
    q.includes("today's date") ||
    q.includes("todays date")
  );
}

// ==========================================
// 5. SAVE CHAT + MEMORY
// ==========================================

function saveConversation() {
  const entries = [
    ...chatLog.querySelectorAll(".message")
  ].map((node) => ({
    role: node.classList.contains("user-message")
      ? "user"
      : "assistant",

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

// ==========================================
// 6. RESTORE CHAT + MEMORY
// ==========================================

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

// ==========================================
// 7. EXTRACT STREAMING TEXT
// ==========================================

function extractStreamText(data) {
  if (!data || typeof data !== "object") {
    return "";
  }

  const content = data.choices?.[0]?.delta?.content;

  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((item) =>
        typeof item === "string"
          ? item
          : item?.text || ""
      )
      .join("");
  }

  // Compatibility with alternative text chunk formats.
  if (typeof data.response === "string") {
    return data.response;
  }

  if (typeof data.text === "string") {
    return data.text;
  }

  return "";
}

// ==========================================
// 8. STREAMING AI REQUEST
// ==========================================

async function askNZ(message, onChunk) {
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
        "Content-Type": "application/json",
        "Accept": "text/event-stream"
      },

      body: JSON.stringify({
        messages
      })
    }
  );

  // Handle server errors before reading the stream.
  if (!response.ok) {
    let errorMessage = `Gateway error: ${response.status}`;

    try {
      const errorData = await response.json();

      if (errorData.error) {
        errorMessage = errorData.error;
      }
    } catch {
      // Keep the default error message.
    }

    throw new Error(errorMessage);
  }

  const contentType =
    response.headers.get("content-type") || "";

  if (!contentType.includes("text/event-stream")) {
    throw new Error(
      "The AI gateway did not return a streaming response."
    );
  }

  if (!response.body) {
    throw new Error("The AI response stream is unavailable.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let fullReply = "";
  let streamFinished = false;

  function processSSELine(line) {
    const trimmed = line.trim();

    if (!trimmed.startsWith("data:")) {
      return;
    }

    const payload = trimmed.slice(5).trim();

    if (!payload || payload === "[DONE]") {
      if (payload === "[DONE]") {
        streamFinished = true;
      }
      return;
    }

    let data;

    try {
      data = JSON.parse(payload);
    } catch {
      return;
    }

    if (data.error) {
      throw new Error(
        typeof data.error === "string"
          ? data.error
          : "AI streaming error."
      );
    }

    const chunk = extractStreamText(data);

    if (chunk) {
      fullReply += chunk;

      if (typeof onChunk === "function") {
        onChunk(chunk);
      }
    }
  }

  try {
    while (true) {
      const { value, done } = await reader.read();

      if (done) {
        break;
      }

      buffer += decoder.decode(value, {
        stream: true
      });

      const lines = buffer.split(/\r?\n/);

      // Keep the unfinished line for the next chunk.
      buffer = lines.pop() || "";

      for (const line of lines) {
        processSSELine(line);
      }

      if (streamFinished) {
        break;
      }
    }

    // Process any remaining bytes and final line.
    buffer += decoder.decode();

    if (buffer.trim()) {
      processSSELine(buffer);
    }

  } catch (error) {
    try {
      await reader.cancel();
    } catch {
      // Ignore cancellation errors.
    }

    throw error;
  }

  if (!fullReply.trim()) {
    throw new Error(
      "NZ received an empty streaming response."
    );
  }

  // Save both sides only after successful completion.
  conversationMessages.push(
    {
      role: "user",
      content: message
    },
    {
      role: "assistant",
      content: fullReply
    }
  );

  conversationMessages = conversationMessages.slice(
    -MAX_HISTORY_MESSAGES
  );

  return fullReply;
}

// ==========================================
// 9. SEND MESSAGE
// ==========================================

async function sendMessage(text) {
  const clean = text.trim().slice(0, 500);

  if (!clean) {
    return;
  }

  addMessage("user", clean);

  // Keep local commands available offline.
  if (
    !AI_ENDPOINT ||
    !navigator.onLine ||
    isLocalCommand(clean)
  ) {
    addMessage("assistant", getLocalReply(clean));
    return;
  }

  // Create the pending assistant message.
  const pending = addMessage(
    "assistant",
    "Thinking…",
    false
  );

  const paragraph = pending.querySelector("p");

  let receivedFirstChunk = false;

  try {
    const reply = await askNZ(clean, (chunk) => {
      // Remove the typing indicator on first chunk.
      if (!receivedFirstChunk) {
        paragraph.textContent = "";
        receivedFirstChunk = true;
      }

      // Display each incoming chunk immediately.
      paragraph.textContent += chunk;

      chatLog.scrollTop = chatLog.scrollHeight;
    });

    paragraph.textContent = reply;

  } catch (error) {
    console.error("NZ AI streaming failed:", error);

    paragraph.textContent =
      "I couldn't complete the AI response. " +
      (error.message ||
        "Please check your connection and Worker configuration.") +
      "\n\nYour local commands remain available.";

  }

  saveConversation();
  chatLog.scrollTop = chatLog.scrollHeight;
}

// ==========================================
// 10. CHAT FORM
// ==========================================

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const message = chatInput.value;

  chatInput.value = "";
  chatInput.focus();

  sendMessage(message);
});

// ==========================================
// 11. PROMPT CHIPS
// ==========================================

document.querySelectorAll(".prompt-chip").forEach((button) => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt || "");
  });
});

// ==========================================
// 12. NAVIGATION
// ==========================================

function showView(view) {
  const showAbout = view === "about";

  aboutSection.hidden = !showAbout;
  chatSection.hidden = showAbout;

  if (view === "chat") {
    chatSection.hidden = false;

    chatSection.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    chatInput.focus();

  } else if (showAbout) {
    aboutSection.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } else {
    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  menu.hidden = true;
  menuBtn.setAttribute("aria-expanded", "false");
}

$("#startChatBtn").addEventListener("click", () => {
  showView("chat");
});

$("#aboutBtn").addEventListener("click", () => {
  showView("about");
});

$("#backHomeBtn").addEventListener("click", () => {
  showView("home");
});

menuBtn.addEventListener("click", () => {
  menu.hidden = !menu.hidden;

  menuBtn.setAttribute(
    "aria-expanded",
    String(!menu.hidden)
  );
});

menu.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    showView(button.dataset.view);
  });
});

// ==========================================
// 13. CLEAR CHAT
// IMPORTANT: MEMORY MUST REMAIN
// ==========================================

$("#clearChatBtn").addEventListener("click", () => {
  if (
    !confirm(
      "Clear the saved PROJECT NZ conversation on this browser?"
    )
  ) {
    return;
  }

  // Remove visible chat only.
  localStorage.removeItem("nz_part1_chat");

  // DO NOT remove nz_conversation_memory.
  // DO NOT reset conversationMessages.

  chatLog.replaceChildren();

  addMessage(
    "assistant",
    "Conversation cleared. NZ local interface is ready."
  );

  menu.hidden = true;

  menuBtn.setAttribute(
    "aria-expanded",
    "false"
  );
});

// ==========================================
// 14. NETWORK STATUS
// ==========================================

function updateNetworkState() {
  const networkState = $("#networkState");

  if (networkState) {
    networkState.textContent =
      navigator.onLine ? "Online" : "Offline";
  }

  const mode = $("#connectionMode");

  if (mode) {
    mode.textContent =
      AI_ENDPOINT && navigator.onLine
        ? "AI READY"
        : "LOCAL MODE";
  }
}

window.addEventListener("online", updateNetworkState);
window.addEventListener("offline", updateNetworkState);

updateNetworkState();

// ==========================================
// 15. RESTORE SAVED CONVERSATION
// ==========================================

loadConversation();

// ==========================================
// 16. PWA INSTALLATION
// ==========================================

let deferredInstallPrompt = null;

const installBtn = $("#installBtn");

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();

  deferredInstallPrompt = event;

  if (installBtn) {
    installBtn.hidden = false;
  }
});

if (installBtn) {
  installBtn.addEventListener("click", async () => {
    if (!deferredInstallPrompt) {
      return;
    }

    deferredInstallPrompt.prompt();

    await deferredInstallPrompt.userChoice;

    deferredInstallPrompt = null;
    installBtn.hidden = true;
  });
}

window.addEventListener("appinstalled", () => {
  if (installBtn) {
    installBtn.hidden = true;
  }

  addMessage(
    "assistant",
    "PROJECT NZ has been installed on this device."
  );
});

// ==========================================
// 17. SERVICE WORKER
// ==========================================

if (
  "serviceWorker" in navigator &&
  (
    location.protocol === "https:" ||
    location.hostname === "localhost"
  )
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .catch((error) => {
        console.error(
          "Service worker registration failed:",
          error
        );
      });
  });
                          }
