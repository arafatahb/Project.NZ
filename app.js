/**
 * PROJECT NZ — FRONTEND APPLICATION
 * Build: 0.6.1
 *
 * Features:
 * - Shared Global Conversation Memory
 * - Multiple Saved Conversations
 * - Automatic Chat Titles
 * - New Chat / Open Old Chat
 * - Delete Specific Chat + Its Memory
 * - SSE streaming + JSON gateway compatibility
 * - Gateway connection health check
 * - Global Memory search / individual delete / clear all
 */

"use strict";

// ==========================================
// 0. DOM REFERENCES + CONFIGURATION
// ==========================================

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

const memorySection = $("#memorySection");
const memoryCount = $("#memoryCount");
const memorySearch = $("#memorySearch");
const memoryList = $("#memoryList");
const clearGlobalMemoryBtn = $("#clearGlobalMemoryBtn");

const connectionMode = $("#connectionMode");
const networkState = $("#networkState");

const AI_ENDPOINT = String(
  window.NZ_CONFIG?.AI_ENDPOINT ||
  "https://nz-ai-gateway.arafathossainur.workers.dev"
).trim().replace(/\/+$/, "");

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
const CONNECTION_CHECK_INTERVAL = 60000;

let conversationMessages = [];
let chatHistory = [];
let activeChatId = null;
let isSending = false;
let connectionCheckTimer = null;

const NZ_SYSTEM_PROMPT = {
  role: "system",
  content:
    "You are NZ, an intelligent assistant developed by Arafat. " +
    "You have access to shared conversation memory from the user's " +
    "other conversations. Use relevant information from that memory " +
    "to answer accurately. Remember the conversation context provided."
};

// ==========================================
// 2. GENERAL UTILITIES
// ==========================================

function safeParseJSON(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch (error) {
    console.warn("Invalid saved JSON:", error);
    return fallback;
  }
}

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
// 3. CREATE + SAVE CHATS
// ==========================================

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

function saveChatHistory() {
  try {
    chatHistory = chatHistory
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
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

  if (!chat || !chatLog) {
    return;
  }

  const entries = Array.from(
    chatLog.querySelectorAll(".message")
  ).map((node) => ({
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

  if (firstUserMessage && chat.title === "New conversation") {
    const title = firstUserMessage.text.trim();
    chat.title =
      title.slice(0, 42) + (title.length > 42 ? "…" : "");
  }

  saveChatHistory();
}

// ==========================================
// 4. CHAT MESSAGE RENDERING
// ==========================================

function addMessage(role, text, save = true) {
  if (!chatLog) {
    return null;
  }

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
    role === "user" ? "YOU" : "NZ · AI ASSISTANT";

  const paragraph = document.createElement("p");
  paragraph.textContent = String(text ?? "");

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
  if (!chatLog) {
    return;
  }

  chatLog.replaceChildren();

  if (!chat || !Array.isArray(chat.messages)) {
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
// 5. GLOBAL MEMORY
// ==========================================

function addToGlobalMemory(chatId, userMessage, assistantMessage) {
  conversationMessages.push(
    {
      role: "user",
      content: userMessage,
      chatId,
      createdAt: Date.now()
    },
    {
      role: "assistant",
      content: assistantMessage,
      chatId,
      createdAt: Date.now()
    }
  );

  conversationMessages = conversationMessages.slice(
    -MAX_HISTORY_MESSAGES
  );

  saveGlobalMemory();
}

function deleteChatMemory(chatId) {
  conversationMessages = conversationMessages.filter(
    (item) => item.chatId !== chatId
  );

  saveGlobalMemory();
}

function renderGlobalMemory() {
  if (!memoryList) {
    console.warn("Global Memory HTML elements were not found.");
    return;
  }

  const searchTerm = String(
    memorySearch?.value || ""
  ).trim().toLowerCase();

  if (memoryCount) {
    memoryCount.textContent = String(conversationMessages.length);
  }

  memoryList.replaceChildren();

  const matchingItems = conversationMessages
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => {
      const content = String(item.content || "").toLowerCase();
      const role = String(item.role || "").toLowerCase();

      return (
        !searchTerm ||
        content.includes(searchTerm) ||
        role.includes(searchTerm)
      );
    })
    .reverse();

  if (matchingItems.length === 0) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = searchTerm
      ? "No matching memories found."
      : "No saved memories yet. NZ will add conversation memories after AI replies.";
    memoryList.append(empty);
    return;
  }

  matchingItems.forEach(({ item, index }) => {
    const card = document.createElement("article");
    card.className = "memory-item";

    const content = document.createElement("p");
    content.className = "memory-item-content";
    content.textContent = String(item.content || "");

    const meta = document.createElement("div");
    meta.className = "memory-item-meta";

    const roleLabel =
      item.role === "user" ? "You said" : "NZ replied";

    const relatedChat = chatHistory.find(
      (chat) => chat.id === item.chatId
    );

    const chatLabel = relatedChat
      ? ` · ${relatedChat.title || "Conversation"}`
      : "";

    const dateLabel = item.createdAt
      ? ` · ${new Date(item.createdAt).toLocaleString()}`
      : "";

    meta.textContent = roleLabel + chatLabel + dateLabel;

    const actions = document.createElement("div");
    actions.className = "memory-item-actions";

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "Delete memory";

    deleteButton.addEventListener("click", () => {
      const confirmed = confirm(
        "Delete this individual memory entry?"
      );

      if (!confirmed) {
        return;
      }

      conversationMessages.splice(index, 1);
      saveGlobalMemory();
      renderGlobalMemory();
    });

    actions.append(deleteButton);
    card.append(content, meta, actions);
    memoryList.append(card);
      });
}

if (memorySearch) {
  memorySearch.addEventListener("input", renderGlobalMemory);
}

if (clearGlobalMemoryBtn) {
  clearGlobalMemoryBtn.addEventListener("click", () => {
    if (isSending) {
      alert("Please wait until the current AI response finishes.");
      return;
    }

    if (conversationMessages.length === 0) {
      alert("Global Memory is already empty.");
      return;
    }

    const confirmed = confirm(
      "Clear all Global Memory?\n\n" +
      "Saved chat transcripts will remain, but NZ will no longer use these memory entries."
    );

    if (!confirmed) {
      return;
    }

    conversationMessages = [];
    saveGlobalMemory();
    renderGlobalMemory();
  });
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
      "PROJECT NZ build 0.6.1\n" +
      "Interface: operational\n" +
      `AI endpoint: ${AI_ENDPOINT ? "configured" : "not configured"}\n` +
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
    "The AI gateway is unavailable right now. " +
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
    const savedMemory = safeParseJSON(
      localStorage.getItem(GLOBAL_MEMORY_KEY),
      []
    );

    conversationMessages = Array.isArray(savedMemory)
      ? savedMemory.filter((item) =>
          item &&
          ["user", "assistant"].includes(item.role) &&
          typeof item.content === "string" &&
          item.content.trim()
        )
      : [];

    const savedChats = safeParseJSON(
      localStorage.getItem(CHAT_HISTORY_KEY),
      null
    );

    chatHistory = Array.isArray(savedChats)
      ? savedChats.filter((chat) =>
          chat &&
          typeof chat.id === "string" &&
          Array.isArray(chat.messages)
        )
      : [];

    // Migrate the earlier single-chat storage format once.
    if (chatHistory.length === 0) {
      const legacyMessages = safeParseJSON(
        localStorage.getItem(LEGACY_CHAT_KEY),
        []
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
          title.slice(0, 42) + (title.length > 42 ? "…" : "");
      }

      chatHistory.push(migratedChat);

      conversationMessages = conversationMessages.map((item) => ({
        ...item,
        chatId: item.chatId || migratedChat.id
      }));

      try {
        localStorage.removeItem(LEGACY_CHAT_KEY);
      } catch (error) {
        console.warn("Legacy storage cleanup failed:", error);
      }

      activeChatId = migratedChat.id;
      saveGlobalMemory();
      saveChatHistory();
    }

    const storedActiveId = localStorage.getItem(ACTIVE_CHAT_KEY);
    const storedChatExists = chatHistory.some(
      (chat) => chat.id === storedActiveId
    );

    if (!activeChatId) {
      activeChatId = storedChatExists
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
    activeChatId = null;

    createNewChat();
    renderChat(getActiveChat());
  }
}

// ==========================================
// 8. STREAMING RESPONSE EXTRACTION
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
        typeof item === "string" ? item : item?.text || ""
      )
      .join("");
  }

  if (typeof data.response === "string") {
    return data.response;
  }

  if (typeof data.reply === "string") {
    return data.reply;
  }

  if (typeof data.text === "string") {
    return data.text;
  }

  return "";
}

// ==========================================
// 9. AI REQUEST — SSE + JSON COMPATIBILITY
// ==========================================

async function askNZ(message, chatId, onChunk) {
  if (!NZ_CONFIG.AI_ENDPOINT) {
    throw new Error("AI gateway URL is not configured.");
  }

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

  const response = await fetch(NZ_CONFIG.AI_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "text/event-stream, application/json"
    },
    cache: "no-store",
    body: JSON.stringify({ messages })
  });

  if (!response.ok) {
    let errorMessage = `Gateway error: ${response.status}`;

    try {
      const errorData = await response.json();
      if (errorData.error) {
        errorMessage = errorData.error;
      }
    } catch {
      // Keep the default HTTP error.
    }

    throw new Error(errorMessage);
  }

  const contentType = (
    response.headers.get("content-type") || ""
  ).toLowerCase();

  // Support the current JSON Worker response as well as SSE streaming.
  if (
    contentType.includes("application/json") ||
    contentType.includes("text/json")
  ) {
    const data = await response.json();

    if (data.error) {
      throw new Error(
        typeof data.error === "string"
          ? data.error
          : "AI gateway returned an error."
      );
    }

    const reply = extractStreamText(data);

    if (!reply.trim()) {
      throw new Error("NZ received an empty response from the gateway.");
    }

    if (typeof onChunk === "function") {
      onChunk(reply);
    }

    if (chatHistory.some((chat) => chat.id === chatId)) {
      addToGlobalMemory(chatId, message, reply);
    }

    return reply;
  }

  if (!contentType.includes("text/event-stream")) {
    throw new Error(
      `Unsupported gateway response type: ${contentType || "unknown"}`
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

    if (!payload) {
      return;
    }

    if (payload === "[DONE]") {
      streamFinished = true;
      return;
    }

    let data;

    try {
      data = JSON.parse(payload);
    } catch {
      // Ignore non-JSON SSE keepalive/comment data.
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

      buffer += decoder.decode(value, { stream: true });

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
      // Ignore stream cancellation errors.
    }

    throw error;
  }

  if (!fullReply.trim()) {
    throw new Error("NZ received an empty streaming response.");
  }

  if (chatHistory.some((chat) => chat.id === chatId)) {
    addToGlobalMemory(chatId, message, fullReply);
  }

  return fullReply;
}
    try {
      data = JSON.parse(payload);
    } catch {
      // Ignore non-JSON SSE keepalive/comment data.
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

      buffer += decoder.decode(value, { stream: true });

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
      // Ignore stream cancellation errors.
    }

    throw error;
  }

  if (!fullReply.trim()) {
    throw new Error("NZ received an empty streaming response.");
  }

  if (chatHistory.some((chat) => chat.id === chatId)) {
    addToGlobalMemory(chatId, message, fullReply);
  }

  return fullReply;
}

// ==========================================
// 10. SEND MESSAGE
// ==========================================

async function sendMessage(text) {
  const clean = String(text ?? "").trim().slice(0, 500);

  if (!clean || isSending) {
    return;
  }

  if (!getActiveChat()) {
    createNewChat();
  }

  const sendingChatId = activeChatId;

  isSending = true;

  if (chatInput) {
    chatInput.disabled = true;
  }

  addMessage("user", clean);

  try {
    if (!AI_ENDPOINT || !navigator.onLine || isLocalCommand(clean)) {
      addMessage("assistant", getLocalReply(clean));
      return;
    }

    const pending = addMessage(
      "assistant",
      "Thinking…",
      false
    );

    const paragraph = pending?.querySelector("p");
    let receivedFirstChunk = false;

    const reply = await askNZ(
      clean,
      sendingChatId,
      (chunk) => {
        if (!paragraph) {
          return;
        }

        if (!receivedFirstChunk) {
          paragraph.textContent = "";
          receivedFirstChunk = true;
        }

        paragraph.textContent += chunk;

        if (chatLog) {
          chatLog.scrollTop = chatLog.scrollHeight;
        }
      }
    );

    if (paragraph) {
      paragraph.textContent = reply;
    }

  } catch (error) {
    console.error("NZ AI request failed:", error);

    addMessage(
      "assistant",
      "I couldn't complete the AI response. " +
      (error?.message || "Please check your connection and gateway.")
    );

  } finally {
    if (
      chatHistory.some((chat) => chat.id === sendingChatId) &&
      activeChatId === sendingChatId
    ) {
      saveConversation();
    }

    isSending = false;

    if (chatInput) {
      chatInput.disabled = false;
      chatInput.focus();
    }

    if (chatLog) {
      chatLog.scrollTop = chatLog.scrollHeight;
    }
  }
}

// ==========================================
// 11. CHAT FORM + PROMPT CHIPS
// ==========================================

if (chatForm && chatInput) {
  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();

    if (isSending) {
      return;
    }

    const message = chatInput.value;
    chatInput.value = "";

    sendMessage(message);
  });
}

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
      chat.updatedAt || chat.createdAt || Date.now()
    ).toLocaleString();

    info.append(title, date);
    info.addEventListener("click", () => openChat(chat.id));

    const actions = document.createElement("div");
    actions.className = "history-actions";

    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.textContent = "Open";
    openButton.addEventListener("click", () => openChat(chat.id));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    deleteButton.className = "history-delete";
    deleteButton.addEventListener("click", () => deleteChat(chat.id));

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

  const chat = chatHistory.find((item) => item.id === chatId);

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
// ==========================================

function startNewChat() {
  if (isSending) {
    alert("Please wait until the current response finishes.");
    return;
  }

  createNewChat();

  if (chatLog) {
    chatLog.replaceChildren();
  }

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

  const chat = chatHistory.find((item) => item.id === chatId);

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

  deleteChatMemory(chatId);

  chatHistory = chatHistory.filter(
    (item) => item.id !== chatId
  );

  if (activeChatId === chatId) {
    if (chatHistory.length > 0) {
      activeChatId = chatHistory[0].id;
      renderChat(getActiveChat());
    } else {
      createNewChat();

      if (chatLog) {
        chatLog.replaceChildren();
      }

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

    const confirmed = confirm(
      "Clear the current conversation?\n\n" +
      "Global Memory and other saved chats will remain."
    );

    if (!confirmed) {
      return;
    }

    if (chatLog) {
      chatLog.replaceChildren();
    }

    addMessage(
      "assistant",
      "Conversation cleared. NZ is ready."
    );

    saveConversation();

    if (menu) {
      menu.hidden = true;
    }
    
    if (menuBtn) {
      menuBtn.setAttribute("aria-expanded", "false");
    }
  });
}

// ==========================================
// 17. NAVIGATION
// ==========================================

function showView(view) {
  const showAbout = view === "about";
  const showHistory = view === "history";
  const showMemory = view === "memory";
  const memoryPanel = memorySection;

  if (chatSection) {
    chatSection.hidden =
      view !== "chat";
  }

  if (aboutSection) {
    aboutSection.hidden = !showAbout;
  }

  if (historySection) {
    historySection.hidden = !showHistory;
  }

  if (memoryPanel) {
    memoryPanel.hidden = !showMemory;
  }

  if (view === "chat") {
    chatSection?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    if (!isSending && chatInput) {
      chatInput.focus();
    }

  } else if (showAbout) {
    aboutSection?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } else if (showHistory) {
    renderChatHistory();

    historySection?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } else if (showMemory) {
    renderGlobalMemory();

    memoryPanel?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } else {
    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  if (menu) {
    menu.hidden = true;
  }

  if (menuBtn) {
    menuBtn.setAttribute("aria-expanded", "false");
  }
}

const startChatBtn = $("#startChatBtn");
if (startChatBtn) {
  startChatBtn.addEventListener("click", () => showView("chat"));
}

const aboutBtn = $("#aboutBtn");
if (aboutBtn) {
  aboutBtn.addEventListener("click", () => showView("about"));
}

const backHomeBtn = $("#backHomeBtn");
if (backHomeBtn) {
  backHomeBtn.addEventListener("click", () => showView("home"));
}

const chatHistoryBtn = $("#chatHistoryBtn");
if (chatHistoryBtn) {
  chatHistoryBtn.addEventListener("click", () => showView("history"));
}

const backToChatBtn = $("#backToChatBtn");
if (backToChatBtn) {
  backToChatBtn.addEventListener("click", () => showView("chat"));
}

const backFromMemoryBtn = $("#backFromMemoryBtn");
if (backFromMemoryBtn) {
  backFromMemoryBtn.addEventListener("click", () => showView("chat"));
}

if (menuBtn && menu) {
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
}

// ==========================================
// 18. CONNECTION STATUS / GATEWAY HEALTH
// ==========================================

function updateConnectionUI(state, detail = "") {
  const isOnline = state === "online";
  const isChecking = state === "checking";

  if (connectionMode) {
    const dot = connectionMode.querySelector("i") ||
      document.createElement("i");

    const label = isOnline
      ? " AI ONLINE"
      : isChecking
        ? " CHECKING"
        : " LOCAL MODE";

    connectionMode.replaceChildren(
      dot,
      document.createTextNode(label)
    );

    connectionMode.classList.remove(
      "online",
      "offline",
      "checking"
    );

    connectionMode.classList.add(state);
    connectionMode.title = detail || label.trim();
  }

  if (networkState) {
    networkState.textContent = isOnline
      ? "Online"
      : isChecking
        ? "Checking…"
        : "Offline / Gateway unavailable";
  }
}

async function checkConnectionStatus() {
  if (!navigator.onLine) {
    updateConnectionUI("offline", "Device reports no internet connection.");
    return false;
  }

  if (!AI_ENDPOINT) {
    updateConnectionUI("offline", "AI endpoint is not configured.");
    return false;
  }

  updateConnectionUI("checking", "Checking the AI gateway…");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch(AI_ENDPOINT, {
      method: "GET",
      headers: {
        "Accept": "application/json"
      },
      cache: "no-store",
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`Gateway returned HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.status !== "online" || data.success === false) {
      throw new Error(data.error || "Gateway health check failed.");
    }

    if (data.aiBinding === false) {
      updateConnectionUI(
        "offline",
        "Gateway is reachable, but the Workers AI binding is unavailable."
      );
      return false;
    }

    updateConnectionUI(
      "online",
      `Gateway online${data.model ? " · " + data.model : ""}`
    );

    return true;

  } catch (error) {
    console.warn("Gateway health check failed:", error);

    updateConnectionUI(
      "offline",
      error.name === "AbortError"
        ? "Gateway health check timed out."
        : error.message
    );

    return false;

  } finally {
    clearTimeout(timeoutId);
  }
}

window.addEventListener("online", checkConnectionStatus);

window.addEventListener("offline", () => {
  updateConnectionUI("offline", "Device reports no internet connection.");
});

function startConnectionMonitor() {
  checkConnectionStatus();

  if (connectionCheckTimer) {
    clearInterval(connectionCheckTimer);
  }

  connectionCheckTimer = setInterval(
    checkConnectionStatus,
    CONNECTION_CHECK_INTERVAL
  );
}

// ==========================================
// 19. PWA INSTALLATION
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
// 20. SERVICE WORKER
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
        console.error("Service worker registration failed:", error);
      });
  });
}

// ==========================================
// 21. APPLICATION INITIALIZATION
// ==========================================

// IMPORTANT: Restore/create the active chat before enabling message sending.
loadConversationData();

// Open the chat view after restoring saved conversation data.
showView("chat");

// Start the real gateway health check.
startConnectionMonitor();

console.log("PROJECT NZ Build 0.6.1 initialized.");
    
