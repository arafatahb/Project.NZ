/**
 * PROJECT NZ — FRONTEND APPLICATION
 * Build: 0.6.0
 * Features:
 * - Shared Global Conversation Memory
 * - Multiple Saved Conversations
 * - Automatic Chat Titles
 * - New Chat / Open Old Chat
 * - Delete Specific Chat + Its Memory
 * - Live AI Streaming
 */

const $ = (selector) => document.querySelector(selector);

const chatLog = $("#chatLog");
const chatForm = $("#chatForm");
const chatInput = $("#chatInput");
const menu = $("#sideMenu");
const menuBtn = $("#menuBtn");

const chatSection = $("#chatSection");
const aboutSection = $("#aboutSection");
const historySection = $("#historySection");
const historyList = $("#historyList");

const AI_ENDPOINT = String(
  window.NZ_CONFIG?.AI_ENDPOINT ||
  "https://nz-ai-gateway.arafathossainur.workers.dev"
).trim();

const NZ_CONFIG = { AI_ENDPOINT };

// ==========================================
// 1. STORAGE CONFIGURATION
// ==========================================

const CHAT_HISTORY_KEY = "nz_chat_history";
const ACTIVE_CHAT_KEY = "nz_active_chat_id";
const GLOBAL_MEMORY_KEY = "nz_conversation_memory";
const LEGACY_CHAT_KEY = "nz_part1_chat";

const MAX_HISTORY_MESSAGES = 20;
const MAX_SAVED_CHATS = 50;
const MAX_CHAT_MESSAGES = 60;

let conversationMessages = [];
let chatHistory = [];
let activeChatId = null;
let isSending = false;

const NZ_SYSTEM_PROMPT = {
  role: "system",
  content:
    "You are NZ, an intelligent assistant developed by Arafat. " +
    "You have access to shared conversation memory from the user's " +
    "other conversations. Use relevant information from that memory " +
    "to answer accurately. Remember the conversation context provided."
};

// ==========================================
// 2. CHAT UTILITIES
// ==========================================

function createChatId() {
  return (
    "chat_" +
    Date.now().toString(36) +
    "_" +
    Math.random().toString(36).slice(2, 9)
  );
}

function nowLabel() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function createNewChat() {
  const chat = {
    id: createChatId(),
    title: "New conversation",
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  chatHistory.unshift(chat);

  activeChatId = chat.id;

  saveChatHistory();
  saveActiveChat();

  return chat;
}

function getActiveChat() {
  return chatHistory.find(
    (chat) => chat.id === activeChatId
  ) || null;
}

function saveActiveChat() {
  try {
    localStorage.setItem(
      ACTIVE_CHAT_KEY,
      activeChatId || ""
    );
  } catch (error) {
    console.warn("Could not save active chat:", error);
  }
}

// ==========================================
// 3. SAVE DATA
// ==========================================

function saveChatHistory() {
  try {
    chatHistory = chatHistory
      .slice(0, MAX_SAVED_CHATS);

    localStorage.setItem(
      CHAT_HISTORY_KEY,
      JSON.stringify(chatHistory)
    );

  } catch (error) {
    console.warn("Could not save chat history:", error);
  }
}

function saveGlobalMemory() {
  try {
    localStorage.setItem(
      GLOBAL_MEMORY_KEY,
      JSON.stringify(conversationMessages)
    );
  } catch (error) {
    console.warn("Could not save global memory:", error);
  }
}

function saveConversation() {
  const chat = getActiveChat();

  if (!chat) {
    return;
  }

  const entries = [
    ...chatLog.querySelectorAll(".message")
  ].map((node) => ({
    role: node.classList.contains("user-message")
      ? "user"
      : "assistant",

    text: node.querySelector("p")?.textContent || ""
  }));

  chat.messages = entries.slice(-MAX_CHAT_MESSAGES);
  chat.updatedAt = Date.now();

  const firstUserMessage = chat.messages.find(
    (item) => item.role === "user"
  );

  if (
    firstUserMessage &&
    chat.title === "New conversation"
  ) {
    chat.title =
      firstUserMessage.text.trim().slice(0, 42) +
      (
        firstUserMessage.text.trim().length > 42
          ? "…"
          : ""
      );
  }

  saveChatHistory();
  saveGlobalMemory();
}

// ==========================================
// 4. RENDER CHAT MESSAGES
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
      : "NZ · AI ASSISTANT";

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

function renderChat(chat) {
  chatLog.replaceChildren();

  if (!chat) {
    return;
  }

  chat.messages.forEach((item) => {
    if (
      item &&
      ["user", "assistant"].includes(item.role) &&
      typeof item.text === "string"
    ) {
      addMessage(item.role, item.text, false);
    }
  });

  chatLog.scrollTop = chatLog.scrollHeight;
}

// ==========================================
// 5. GLOBAL MEMORY MANAGEMENT
// ==========================================

function addToGlobalMemory(chatId, userMessage, assistantMessage) {
  conversationMessages.push(
    {
      role: "user",
      content: userMessage,
      chatId
    },
    {
      role: "assistant",
      content: assistantMessage,
      chatId
    }
  );

  conversationMessages = conversationMessages.slice(
    -MAX_HISTORY_MESSAGES
  );

  saveGlobalMemory();
}

function deleteChatMemory(chatId) {
  // Remove only memory belonging to this chat.
  conversationMessages = conversationMessages.filter(
    (item) => item.chatId !== chatId
  );

  saveGlobalMemory();
}

// ==========================================
// 6. LOCAL COMMANDS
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
      "PROJECT NZ build 0.6.0\n" +
      "Interface: operational\n" +
      `Mode: ${AI_ENDPOINT && navigator.onLine ? "AI gateway configured" : "local mode"}\n` +
      `Network: ${navigator.onLine ? "online" : "offline"}\n` +
      "Chat history: enabled\n" +
      "Global memory: enabled\n" +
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
// 7. RESTORE SAVED DATA + LEGACY MIGRATION
// ==========================================

function loadConversationData() {
  try {
    // Restore global memory.
    const savedMemory = JSON.parse(
      localStorage.getItem(GLOBAL_MEMORY_KEY) || "[]"
    );

    if (Array.isArray(savedMemory)) {
      conversationMessages = savedMemory
        .filter((item) =>
          item &&
          ["user", "assistant"].includes(item.role) &&
          typeof item.content === "string" &&
          item.content.trim()
        );
    }

    // Restore saved chat history.
    const savedChats = JSON.parse(
      localStorage.getItem(CHAT_HISTORY_KEY) || "null"
    );

    if (Array.isArray(savedChats)) {
      chatHistory = savedChats.filter((chat) =>
        chat &&
        typeof chat.id === "string" &&
        Array.isArray(chat.messages)
      );
    }

    // Migrate the previous single-chat version.
    if (chatHistory.length === 0) {
      const legacyMessages = JSON.parse(
        localStorage.getItem(LEGACY_CHAT_KEY) || "[]"
      );

      const migratedChat = {
        id: createChatId(),
        title: "Previous conversation",
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };

      if (Array.isArray(legacyMessages)) {
        migratedChat.messages = legacyMessages
          .filter((item) =>
            item &&
            ["user", "assistant"].includes(item.role) &&
            typeof item.text === "string"
          )
          .slice(-MAX_CHAT_MESSAGES);
      }

      const firstUserMessage = migratedChat.messages.find(
        (item) => item.role === "user"
      );

      if (firstUserMessage) {
        const title = firstUserMessage.text.trim();

        migratedChat.title =
          title.slice(0, 42) +
          (title.length > 42 ? "…" : "");
      }

      chatHistory.push(migratedChat);

      // Assign old memory to the migrated conversation.
      conversationMessages = conversationMessages.map(
        (item) => ({
          ...item,
          chatId: migratedChat.id
        })
      );

      localStorage.removeItem(LEGACY_CHAT_KEY);

      saveGlobalMemory();
      saveChatHistory();

      activeChatId = migratedChat.id;
    }

    // Restore the previously active chat.
    if (!activeChatId) {
      const storedActiveId = localStorage.getItem(
        ACTIVE_CHAT_KEY
      );

      const activeExists = chatHistory.some(
        (chat) => chat.id === storedActiveId
      );

      activeChatId = activeExists
        ? storedActiveId
        : chatHistory[0]?.id || null;
    }

    if (!getActiveChat()) {
      createNewChat();
    }

    saveActiveChat();

    renderChat(getActiveChat());

  } catch (error) {
    console.error("Conversation restoration failed:", error);

    conversationMessages = [];
    chatHistory = [];

    createNewChat();
    renderChat(getActiveChat());
  }
}

// ==========================================
// 8. EXTRACT STREAMING TEXT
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

  if (typeof data.response === "string") {
    return data.response;
  }

  if (typeof data.text === "string") {
    return data.text;
  }

  return "";
}

// ==========================================
// 9. AI STREAMING REQUEST
// ==========================================

async function askNZ(message, chatId, onChunk) {
  // All chats share the same global memory.
  // Internal chatId is not sent to the AI gateway.
  const sharedMessages = conversationMessages
    .slice(-MAX_HISTORY_MESSAGES)
    .map((item) => ({
      role: item.role,
      content: item.content
    }));

  const messages = [
    NZ_SYSTEM_PROMPT,
    ...sharedMessages,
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

  if (!response.ok) {
    let errorMessage = `Gateway error: ${response.status}`;

    try {
      const errorData = await response.json();

      if (errorData.error) {
        errorMessage = errorData.error;
      }
    } catch {
      // Keep default error.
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

      buffer = lines.pop() || "";

      for (const line of lines) {
        processSSELine(line);
      }

      if (streamFinished) {
        break;
      }
    }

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

  // Save memory only if this chat still exists.
  const chatStillExists = chatHistory.some(
    (chat) => chat.id === chatId
  );

  if (chatStillExists) {
    addToGlobalMemory(chatId, message, fullReply);
  }

  return fullReply;
}

// ==========================================
// 10. SEND MESSAGE
// ==========================================

async function sendMessage(text) {
  const clean = text.trim().slice(0, 500);

  if (!clean || isSending) {
    return;
  }

  const chat = getActiveChat();

  if (!chat) {
    return;
  }

  const sendingChatId = chat.id;

  isSending = true;

  if (chatInput) {
    chatInput.disabled = true;
  }

  addMessage("user", clean);

  if (
    !AI_ENDPOINT ||
    !navigator.onLine ||
    isLocalCommand(clean)
  ) {
    addMessage("assistant", getLocalReply(clean));

    isSending = false;

    if (chatInput) {
      chatInput.disabled = false;
      chatInput.focus();
    }

    return;
  }

  const pending = addMessage(
    "assistant",
    "Thinking…",
    false
  );

  const paragraph = pending.querySelector("p");

  let receivedFirstChunk = false;

  try {
    const reply = await askNZ(
      clean,
      sendingChatId,
      (chunk) => {
        if (!receivedFirstChunk) {
          paragraph.textContent = "";
          receivedFirstChunk = true;
        }

        paragraph.textContent += chunk;

        chatLog.scrollTop = chatLog.scrollHeight;
      }
    );

    paragraph.textContent = reply;

  } catch (error) {
    console.error("NZ AI streaming failed:", error);

    paragraph.textContent =
      "I couldn't complete the AI response. " +
      (error.message ||
        "Please check your connection and Worker configuration.") +
      "\n\nYour local commands remain available.";
  }

  // Save only if the original chat still exists.
  if (
    chatHistory.some((item) => item.id === sendingChatId) &&
    activeChatId === sendingChatId
  ) {
    saveConversation();
  }

  isSending = false;

  if (chatInput) {
    chatInput.disabled = false;
    chatInput.focus();
  }

  chatLog.scrollTop = chatLog.scrollHeight;
}

// ==========================================
// 11. CHAT FORM + PROMPT CHIPS
// ==========================================

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();

  if (isSending) {
    return;
  }

  const message = chatInput.value;

  chatInput.value = "";

  sendMessage(message);
});

document.querySelectorAll(".prompt-chip").forEach((button) => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt || "");
  });
});

// ==========================================
// 12. CHAT HISTORY INTERFACE
// ==========================================

function renderChatHistory() {
  if (!historyList) {
    return;
  }

  historyList.replaceChildren();

  if (chatHistory.length === 0) {
    const empty = document.createElement("p");

    empty.className = "history-empty";
    empty.textContent = "No saved conversations yet.";

    historyList.append(empty);
    return;
  }

  chatHistory.forEach((chat) => {
    const item = document.createElement("div");
    item.className = "history-item";

    const info = document.createElement("div");
    info.className = "history-info";

    const title = document.createElement("span");
    title.className = "history-title";
    title.textContent = chat.title || "New conversation";

    const date = document.createElement("span");
    date.className = "history-date";

    date.textContent = new Date(
      chat.updatedAt || chat.createdAt
    ).toLocaleString();

    info.append(title, date);

    info.addEventListener("click", () => {
      openChat(chat.id);
    });

    const actions = document.createElement("div");
    actions.className = "history-actions";

    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.textContent = "Open";

    openButton.addEventListener("click", () => {
      openChat(chat.id);
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    deleteButton.className = "history-delete";

    deleteButton.addEventListener("click", () => {
      deleteChat(chat.id);
    });

    actions.append(openButton, deleteButton);
    item.append(info, actions);

    historyList.append(item);
  });
}

// ==========================================
// 13. OPEN OLD CHAT
// ==========================================

function openChat(chatId) {
  if (isSending) {
    alert("Please wait until the current response finishes.");
    return;
  }

  const chat = chatHistory.find(
    (item) => item.id === chatId
  );

  if (!chat) {
    return;
  }

  activeChatId = chat.id;

  saveActiveChat();

  renderChat(chat);

  showView("chat");
}

// ==========================================
// 14. NEW CHAT
// ==========
function startNewChat() {
  if (isSending) {
    alert("Please wait until the current response finishes.");
    return;
  }

  createNewChat();

  chatLog.replaceChildren();

  addMessage(
    "assistant",
    "Hello. I'm NZ. How can I help you today?"
  );

  showView("chat");
}

const newChatBtn = $("#newChatBtn");

if (newChatBtn) {
  newChatBtn.addEventListener("click", startNewChat);
}
// ==========================================
// 15. DELETE SPECIFIC CHAT + ITS MEMORY
// ==========================================

function deleteChat(chatId) {
  if (isSending) {
    alert("Please wait until the current response finishes.");
    return;
  }

  const chat = chatHistory.find(
    (item) => item.id === chatId
  );

  if (!chat) {
    return;
  }

  const confirmed = confirm(
    `Delete "${chat.title}" and its related Global Memory?\n\n` +
    "This action cannot be undone."
  );

  if (!confirmed) {
    return;
  }

  // Delete this chat's memory entries.
  deleteChatMemory(chatId);

  // Delete only this chat's transcript.
  chatHistory = chatHistory.filter(
    (item) => item.id !== chatId
  );

  if (activeChatId === chatId) {
    if (chatHistory.length > 0) {
      activeChatId = chatHistory[0].id;

      renderChat(getActiveChat());

    } else {
      createNewChat();

      chatLog.replaceChildren();

      addMessage(
        "assistant",
        "Hello. I'm NZ. How can I help you today?"
      );
    }
  }
  saveChatHistory();
  saveActiveChat();

  renderChatHistory();

  if (historySection && !historySection.hidden) {
    showView("history");
  }
}

// ==========================================
// 16. CLEAR CURRENT CHAT
// ==========================================

const clearChatBtn = $("#clearChatBtn");

if (clearChatBtn) {
  clearChatBtn.addEventListener("click", () => {
    if (isSending) {
      alert("Please wait until the current response finishes.");
      return;
    }

    if (
      !confirm(
        "Clear the current conversation?\n\n" +
        "Global Memory and other saved chats will remain."
      )
    ) {
      return;
    }

    // Clear current transcript only.
    chatLog.replaceChildren();

    addMessage(
      "assistant",
      "Conversation cleared. NZ is ready."
    );

    // Global memory is intentionally preserved.
    saveConversation();
    
menu.hidden = true;

    menuBtn.setAttribute(
      "aria-expanded",
      "false"
    );
  });
}


// ==========================================
// 17. NAVIGATION
// ==========================================

function showView(view) {
  const showAbout = view === "about";
  const showHistory = view === "history";
  const showMemory = view === "memory";

  const memorySection = $("#memorySection");

  chatSection.hidden =
    showAbout || showHistory || showMemory;

  if (aboutSection) {
    aboutSection.hidden = !showAbout;
  }

  if (historySection) {
    historySection.hidden = !showHistory;
  }

  if (memorySection) {
    memorySection.hidden = !showMemory;
  }

  if (view === "chat") {
    chatSection.hidden = false;

    chatSection.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    if (!isSending) {
      chatInput.focus();
    }

  } else if (showAbout) {
    aboutSection.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } else if (showHistory) {
    renderChatHistory();

    historySection.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } else if (showMemory) {
    if (typeof renderGlobalMemory === "function") {
      renderGlobalMemory();
    }

    memorySection.scrollIntoView({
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

  menuBtn.setAttribute(
    "aria-expanded",
    "false"
  );
}

// Start Chat
$("#startChatBtn").addEventListener("click", () => {
  showView("chat");
});

// About
$("#aboutBtn").addEventListener("click", () => {
  showView("about");
});

// Back Home
$("#backHomeBtn").addEventListener("click", () => {
  showView("home");
});

// Chat History
const chatHistoryBtn = $("#chatHistoryBtn");

if (chatHistoryBtn) {
  chatHistoryBtn.addEventListener("click", () => {
    showView("history");
  });
}

// Back to Chat
const backToChatBtn = $("#backToChatBtn");

if (backToChatBtn) {
  backToChatBtn.addEventListener("click", () => {
    showView("chat");
  });
}

// Back from Memory
const backFromMemoryBtn = $("#backFromMemoryBtn");

if (backFromMemoryBtn) {
  backFromMemoryBtn.addEventListener("click", () => {
    showView("chat");
  });
}

// Menu Button
menuBtn.addEventListener("click", () => {
  menu.hidden = !menu.hidden;

  menuBtn.setAttribute(
    "aria-expanded",
    String(!menu.hidden)
  );
});

// Navigation Menu Items
menu.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    showView(button.dataset.view);
  });
});
// ==========================================
// INITIAL VIEW
// ==========================================

showView("chat");
// ==========================================
// 20. PWA INSTALLATION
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
});

// ==========================================
// 21. SERVICE WORKER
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
