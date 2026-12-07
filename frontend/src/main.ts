import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/chat.css";
import "./styles/robot.css";

import { marked } from "marked";
import {
  fetchConfig,
  fetchConversationHistory,
  resetConversation,
  updateVisitorName,
  streamChatMessage,
  getCookie,
  setCookie,
  deleteCookie,
  Message,
  ToolCallData,
} from "./api";
import { createRobotAvatar, setRobotState } from "./components/RobotAvatar";

// Configure marked options for GitHub Flavored Markdown and line breaks
marked.setOptions({
  gfm: true,
  breaks: true,
});

// Cached DOM Elements
const htmlEl = document.documentElement;
const themeToggleBtn = document.getElementById("themeToggleBtn") as HTMLButtonElement | null;
const themeIcon = document.getElementById("themeIcon") as unknown as SVGElement | null;
const visitorNameInput = document.getElementById("visitorNameInput") as HTMLInputElement | null;
const keepChatSwitch = document.getElementById("keepChatSwitch") as HTMLInputElement | null;
const resetBtn = document.getElementById("resetBtn") as HTMLButtonElement | null;
const convoScroll = document.getElementById("convoScroll") as HTMLDivElement | null;
const messagesContainer = document.getElementById("messagesContainer") as HTMLDivElement | null;
const introCard = document.getElementById("introCard") as HTMLDivElement | null;
const introRobotContainer = document.getElementById("introRobotContainer") as HTMLDivElement | null;
const suggestGrid = document.getElementById("suggestGrid") as HTMLDivElement | null;
const composerForm = document.getElementById("composerForm") as HTMLFormElement | null;
const messageInput = document.getElementById("messageInput") as HTMLTextAreaElement | null;
const sendBtn = document.getElementById("sendBtn") as HTMLButtonElement | null;

const CONVERSATION_STORAGE_KEY = "prernova_conversation_id";

// Application State
let conversationId: string | null = null;
let ownerName = "Prerna Kumari Sharma";
let currentVisitorName = "";
let isGenerating = false;
let lastActivityTime = Date.now();
let pollIntervalId: number | null = null;
let introRobotEl: HTMLElement | null = null;
let abortController: AbortController | null = null;
const renderedMessageKeys = new Set<string>();

function isKeepChatEnabled(): boolean {
  if (keepChatSwitch) return keepChatSwitch.checked;
  try {
    return localStorage.getItem("prernova_keep_chat") !== "false";
  } catch {
    return true;
  }
}

function getPersistedConversationId(): string | null {
  const cookieCid = getCookie("conversation_id") || getCookie("prernova_session");
  if (cookieCid) return cookieCid;
  try {
    return localStorage.getItem(CONVERSATION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function persistConversationId(cid: string): void {
  conversationId = cid;
  if (isKeepChatEnabled()) {
    setCookie("conversation_id", cid);
    setCookie("prernova_session", cid);
    try {
      localStorage.setItem(CONVERSATION_STORAGE_KEY, cid);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  } else {
    clearPersistedConversationId();
  }
}

function clearPersistedConversationId(): void {
  deleteCookie("conversation_id");
  deleteCookie("prernova_session");
  try {
    localStorage.removeItem(CONVERSATION_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

/**
 * Initialize application once DOM is ready
 */
document.addEventListener("DOMContentLoaded", async () => {
  setupTheme();
  setupIntroRobot();
  setupEventListeners();
  adjustComposerHeight();

  // Load visitor session preferences
  const keepChat = localStorage.getItem("prernova_keep_chat") !== "false";
  if (keepChatSwitch) {
    keepChatSwitch.checked = keepChat;
  }

  const storedName = localStorage.getItem("prernova_visitor_name") || "";
  if (storedName) {
    currentVisitorName = storedName;
    if (visitorNameInput) visitorNameInput.value = storedName;
  }

  // Load public config from backend
  try {
    const config = await fetchConfig();
    if (config.owner_name) {
      ownerName = config.owner_name;
    }
  } catch (err) {
    console.warn("Could not load backend public config:", err);
  }

  // Resolve persisted conversation ID (first-party cookie + localStorage)
  conversationId = getPersistedConversationId();

  if (keepChat && conversationId) {
    persistConversationId(conversationId);
    await loadConversation(conversationId);
  } else if (!keepChat && conversationId) {
    clearPersistedConversationId();
    conversationId = null;
  }

  // Start polling for live human owner responses
  startPolling();

  // Handle FAQ deep linking (?q=1 or #faq=1)
  checkDeepLink();

  // Focus message composer
  if (messageInput) {
    messageInput.focus();
  }
});

// ============================================================================
// THEME MANAGEMENT
// ============================================================================

function setupTheme(): void {
  const savedTheme = localStorage.getItem("prernova_theme") || localStorage.getItem("avatar-theme") || "light";
  applyTheme(savedTheme);

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
      const current = htmlEl.getAttribute("data-theme") || "light";
      const next = current === "dark" ? "light" : "dark";
      applyTheme(next);
    });
  }
}

function applyTheme(theme: string): void {
  htmlEl.setAttribute("data-theme", theme);
  localStorage.setItem("prernova_theme", theme);
  if (themeIcon) {
    const iconId = theme === "dark" ? "#i-sun" : "#i-moon";
    themeIcon.innerHTML = `<use href="${iconId}"/>`;
  }
}

// ============================================================================
// INTRO ROBOT SETUP
// ============================================================================

function setupIntroRobot(): void {
  if (introRobotContainer) {
    introRobotContainer.innerHTML = "";
    const avatar = createRobotAvatar("lg", "idle");
    introRobotEl = avatar;
    introRobotContainer.appendChild(avatar);
  }
}

// ============================================================================
// EVENT LISTENERS
// ============================================================================

function setupEventListeners(): void {
  // Visitor Name Input
  if (visitorNameInput) {
    const handleNameUpdate = async () => {
      if (!visitorNameInput) return;
      const name = visitorNameInput.value.trim();
      currentVisitorName = name;
      localStorage.setItem("prernova_visitor_name", name);
      if (conversationId && name) {
        try {
          await updateVisitorName(conversationId, name);
        } catch (err) {
          console.warn("Failed to update visitor name on backend:", err);
        }
      }
    };
    visitorNameInput.addEventListener("change", handleNameUpdate);
    visitorNameInput.addEventListener("blur", handleNameUpdate);
  }

  // Keep Chat Switch
  if (keepChatSwitch) {
    keepChatSwitch.addEventListener("change", () => {
      if (!keepChatSwitch) return;
      const isChecked = keepChatSwitch.checked;
      localStorage.setItem("prernova_keep_chat", String(isChecked));
      if (!isChecked) {
        clearPersistedConversationId();
      } else if (conversationId) {
        persistConversationId(conversationId);
      }
    });
  }

  // Reset Button
  if (resetBtn) {
    resetBtn.addEventListener("click", handleReset);
  }

  // Composer Textarea & Form
  if (messageInput) {
    messageInput.addEventListener("input", () => {
      adjustComposerHeight();
      updateSendButtonState();
    });

    messageInput.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submitMessage();
      }
    });

    messageInput.addEventListener("focus", () => {
      if (introRobotEl && !isGenerating) {
        setRobotState(introRobotEl, "listening");
      }
    });

    messageInput.addEventListener("blur", () => {
      if (introRobotEl && !isGenerating) {
        setRobotState(introRobotEl, "idle");
      }
    });
  }

  if (composerForm) {
    composerForm.addEventListener("submit", (e: Event) => {
      e.preventDefault();
      submitMessage();
    });
  }

  // Suggested Questions
  if (suggestGrid) {
    suggestGrid.addEventListener("click", (e: Event) => {
      const card = (e.target as HTMLElement).closest(".suggest-card") as HTMLElement | null;
      if (!card) return;
      const query = card.getAttribute("data-query");
      if (query && !isGenerating) {
        submitMessage(query);
      }
    });
  }
}

// ============================================================================
// COMPOSER & SUBMISSION FLOW
// ============================================================================

function adjustComposerHeight(): void {
  if (!messageInput) return;
  messageInput.style.height = "auto";
  const newHeight = Math.min(messageInput.scrollHeight, 160);
  messageInput.style.height = `${newHeight}px`;
}

function updateSendButtonState(): void {
  if (!sendBtn || !messageInput) return;
  const hasText = messageInput.value.trim().length > 0;
  sendBtn.disabled = !hasText || isGenerating;
}

function focusComposer(): void {
  if (messageInput) {
    messageInput.focus();
  }
}

/**
 * Handle user message submission (typed or suggested question)
 */
async function submitMessage(overrideText?: string): Promise<void> {
  const text = (overrideText ?? messageInput?.value ?? "").trim();
  if (!text || isGenerating) return;

  isGenerating = true;
  lastActivityTime = Date.now();

  // Clear input
  if (messageInput) {
    messageInput.value = "";
    adjustComposerHeight();
  }
  updateSendButtonState();

  // Hide intro card once conversation begins
  if (introCard) {
    introCard.style.display = "none";
  }

  // 1. Render optimistic visitor message
  const visitorDisplayName = currentVisitorName || "Visitor";
  renderVisitorMessage(text, visitorDisplayName);
  scrollToBottom();

  // 2. Prepare Avatar response container
  const streamElements = createAvatarStreamContainer();
  if (messagesContainer) {
    messagesContainer.appendChild(streamElements.wrapper);
  }
  scrollToBottom();

  abortController = new AbortController();
  let accumulatedContent = "";
  let receivedInstant = false;

  try {
    await streamChatMessage(
      text,
      conversationId,
      currentVisitorName || null,
      {
        onStatus: (_status: string) => {
          // Status updates from agent workflow
        },
        onToolCall: (data: ToolCallData) => {
          updateToolStatus(streamElements.toolStack, data);
          scrollToBottom();
        },
        onInstant: (data: { content: string; faq: number; conversation_id?: string }) => {
          if (data.conversation_id) {
            persistConversationId(data.conversation_id);
          }
          receivedInstant = true;
          streamElements.instantTag.style.display = "inline-flex";
          streamElements.instantTag.textContent = `instant · Q${data.faq}`;
          setRobotState(streamElements.robotEl, "responding");
          accumulatedContent = data.content;
          streamElements.bubble.innerHTML = marked.parse(accumulatedContent) as string;
          enhanceCodeBlocks(streamElements.bubble);
          scrollToBottom();
        },
        onDelta: (delta: string) => {
          if (receivedInstant) return;
          if (accumulatedContent === "") {
            // Remove typing indicator on first delta and transition state
            setRobotState(streamElements.robotEl, "responding");
            const typing = streamElements.bubble.querySelector(".typing");
            if (typing) typing.remove();
          }
          accumulatedContent += delta;
          streamElements.bubble.innerHTML = marked.parse(accumulatedContent) as string;
          enhanceCodeBlocks(streamElements.bubble);
          scrollToBottom();
        },
        onDone: (data: { content: string; needs_attention: boolean; tool_calls: any[]; conversation_id?: string }) => {
          if (data.conversation_id) {
            persistConversationId(data.conversation_id);
          }

          // Clean up typing indicator if still present
          const typing = streamElements.bubble.querySelector(".typing");
          if (typing) typing.remove();

          if (!accumulatedContent && data.content) {
            accumulatedContent = data.content;
            streamElements.bubble.innerHTML = marked.parse(accumulatedContent) as string;
            enhanceCodeBlocks(streamElements.bubble);
          }

          if (data.needs_attention) {
            const badge = document.createElement("div");
            badge.className = "attention-badge";
            badge.style.cssText = "margin-top:6px;font-family:var(--font-mono);font-size:var(--text-3xs);color:var(--accent-amber);background:var(--c-amber-soft);padding:3px 8px;border-radius:var(--radius-pill);border:1px solid rgba(242,153,74,0.3);width:fit-content;display:inline-flex;align-items:center;gap:4px";
            badge.innerHTML = `<span>⚡ Forwarded to Prerna's attention</span>`;
            streamElements.msgContent.appendChild(badge);
          }

          setRobotState(streamElements.robotEl, "success");
          setTimeout(() => {
            setRobotState(streamElements.robotEl, "idle");
          }, 2000);
          scrollToBottom();
        },
        onError: (err: string) => {
          setRobotState(streamElements.robotEl, "error");
          const typing = streamElements.bubble.querySelector(".typing");
          if (typing) typing.remove();
          streamElements.bubble.innerHTML = `<span style="color:var(--c-red-alert);font-size:var(--text-sm)">${escapeHtml(err)}</span>`;
          setTimeout(() => {
            setRobotState(streamElements.robotEl, "idle");
          }, 3500);
          scrollToBottom();
        },
      },
      abortController.signal,
    );
  } catch (err: any) {
    if (err.name !== "AbortError") {
      setRobotState(streamElements.robotEl, "error");
      const typing = streamElements.bubble.querySelector(".typing");
      if (typing) typing.remove();
      streamElements.bubble.innerHTML = `<span style="color:var(--c-red-alert);font-size:var(--text-sm)">Connection error: ${escapeHtml(err.message || String(err))}</span>`;
      setTimeout(() => {
        setRobotState(streamElements.robotEl, "idle");
      }, 3500);
    }
  } finally {
    isGenerating = false;
    updateSendButtonState();
    focusComposer();
    scrollToBottom();

    // Sync conversation ID if available from local cookie/storage or active session
    const syncedCid = conversationId || getPersistedConversationId();
    if (syncedCid) {
      persistConversationId(syncedCid);
    }
  }
}

// ============================================================================
// DOM RENDERING HELPERS
// ============================================================================

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "V";
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function renderVisitorMessage(content: string, name: string): void {
  if (!messagesContainer) return;
  const row = document.createElement("div");
  row.className = "msg msg--visitor";
  row.innerHTML = `
    <div class="msg-content">
      <div class="bubble">${escapeHtml(content)}</div>
    </div>
    <div class="avatar avatar-initials" title="${escapeHtml(name)}">${getInitials(name)}</div>
  `;
  messagesContainer.appendChild(row);
}

interface AvatarStreamElements {
  wrapper: HTMLElement;
  robotEl: HTMLElement;
  msgContent: HTMLElement;
  toolStack: HTMLElement;
  instantTag: HTMLElement;
  bubble: HTMLElement;
}

function createAvatarStreamContainer(): AvatarStreamElements {
  const row = document.createElement("div");
  row.className = "msg msg--avatar";

  // Single robot avatar for this response
  const robotEl = createRobotAvatar("sm", "thinking");
  row.appendChild(robotEl);

  const msgContent = document.createElement("div");
  msgContent.className = "msg-content";

  const toolStack = document.createElement("div");
  toolStack.className = "tool-status-stack";

  const instantTag = document.createElement("div");
  instantTag.className = "instant-tag";
  instantTag.style.display = "none";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.innerHTML = `
    <span class="typing">
      <span class="dots"><span></span><span></span><span></span></span>
      Prernova is thinking...
    </span>
  `;

  msgContent.appendChild(toolStack);
  msgContent.appendChild(instantTag);
  msgContent.appendChild(bubble);
  row.appendChild(msgContent);

  return {
    wrapper: row,
    robotEl,
    msgContent,
    toolStack,
    instantTag,
    bubble,
  };
}

function updateToolStatus(toolStack: HTMLElement, data: ToolCallData): void {
  let line = toolStack.querySelector(`[data-tool="${data.tool}"]`) as HTMLElement | null;
  if (!line) {
    line = document.createElement("div");
    line.className = "tool-status-line";
    line.setAttribute("data-tool", data.tool);
    toolStack.appendChild(line);
  }

  if (data.status === "completed") {
    line.className = "tool-status-line is-done";
    line.innerHTML = `<svg class="icon icon--sm" style="color:var(--accent-mint);width:12px;height:12px"><use href="#i-check"/></svg> ${escapeHtml(data.detail)}`;
  } else {
    line.className = "tool-status-line";
    line.innerHTML = `<svg class="icon icon--sm" style="color:var(--accent-cyan);width:12px;height:12px"><use href="#i-tool"/></svg> ${escapeHtml(data.detail)}`;
  }
}

/**
 * Enhance markdown-rendered code blocks with language header and copy button
 */
function enhanceCodeBlocks(container: HTMLElement): void {
  const preElements = container.querySelectorAll("pre");
  preElements.forEach((pre) => {
    if (pre.querySelector(".code-block-header")) return;
    const code = pre.querySelector("code");
    if (!code) return;

    const match = /language-([a-zA-Z0-9_-]+)/.exec(code.className || "");
    const lang = match ? match[1] : "code";

    const header = document.createElement("div");
    header.className = "code-block-header";
    header.innerHTML = `
      <span class="code-lang">${lang}</span>
      <button class="code-copy-btn" type="button" title="Copy code">
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        <span>Copy</span>
      </button>
    `;

    const copyBtn = header.querySelector(".code-copy-btn") as HTMLButtonElement;
    copyBtn?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(code.innerText);
        copyBtn.classList.add("copied");
        copyBtn.innerHTML = `
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12.5l4.2 4.3L19 7"/></svg>
          <span>Copied!</span>
        `;
        setTimeout(() => {
          copyBtn.classList.remove("copied");
          copyBtn.innerHTML = `
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            <span>Copy</span>
          `;
        }, 2000);
      } catch (err) {
        console.error("Failed to copy code to clipboard:", err);
      }
    });

    pre.insertBefore(header, code);
  });
}

/**
 * Render a message from historical session or live poll
 */
function renderHistoricalMessage(msg: Message): void {
  if (!messagesContainer) return;
  const msgKey = `${msg.id || ""}_${msg.created_at || ""}_${msg.role}_${msg.content.slice(0, 30)}`;
  if (renderedMessageKeys.has(msgKey)) return;
  renderedMessageKeys.add(msgKey);

  if (msg.role === "visitor") {
    const name = msg.conversation_name || "Visitor";
    renderVisitorMessage(msg.content, name);
  } else if (msg.role === "avatar") {
    const row = document.createElement("div");
    row.className = "msg msg--avatar";

    const robotEl = createRobotAvatar("sm", "idle");

    let toolMarkup = "";
    if (msg.tool_calls && Array.isArray(msg.tool_calls)) {
      const toolLines = (msg.tool_calls as any[])
        .filter((t: any) => t && t.tool !== "instant_faq")
        .map(
          (t: any) =>
            `<div class="tool-status-line is-done"><svg class="icon icon--sm" style="color:var(--accent-mint);width:12px;height:12px"><use href="#i-check"/></svg> ${escapeHtml(t.tool || "tool")} · done</div>`,
        )
        .join("");
      if (toolLines) {
        toolMarkup = `<div class="tool-status-stack">${toolLines}</div>`;
      }
    }

    let instantMarkup = "";
    const instantCall = Array.isArray(msg.tool_calls) && (msg.tool_calls as any[]).find((t: any) => t && t.tool === "instant_faq");
    if (instantCall) {
      instantMarkup = `<div class="instant-tag">instant · Q${instantCall.args?.question_number || ""}</div>`;
    }

    const htmlContent = marked.parse(msg.content) as string;

    const msgContent = document.createElement("div");
    msgContent.className = "msg-content";
    msgContent.innerHTML = `
      ${toolMarkup}
      ${instantMarkup}
      <div class="bubble">${htmlContent}</div>
    `;

    enhanceCodeBlocks(msgContent);

    row.appendChild(robotEl);
    row.appendChild(msgContent);
    messagesContainer.appendChild(row);
  } else if (msg.role === "human") {
    renderHumanMessage(msg.content);
  }
}

/**
 * Render human owner response with verified branding
 */
function renderHumanMessage(content: string): void {
  if (!messagesContainer) return;
  const row = document.createElement("div");
  row.className = "msg msg--human";

  const avatarDiv = document.createElement("div");
  avatarDiv.className = "avatar avatar-human";
  avatarDiv.innerHTML = `
    <img src="/assets/avatar-human.png" alt="${escapeHtml(ownerName)}" />
    <span class="avatar-spark" title="Live human response"><svg class="icon icon--sm"><use href="#i-spark"/></svg></span>
  `;

  const htmlContent = marked.parse(content) as string;

  const msgContent = document.createElement("div");
  msgContent.className = "msg-content";
  msgContent.innerHTML = `
    <div class="human-tag">
      <span class="live-dot"></span>
      <span>${escapeHtml(ownerName)} · live</span>
    </div>
    <div class="bubble">${htmlContent}</div>
  `;

  enhanceCodeBlocks(msgContent);

  row.appendChild(avatarDiv);
  row.appendChild(msgContent);
  messagesContainer.appendChild(row);
}

function scrollToBottom(): void {
  if (!convoScroll) return;
  requestAnimationFrame(() => {
    convoScroll.scrollTop = convoScroll.scrollHeight;
  });
}

// ============================================================================
// CONVERSATION LIFECYCLE & POLLING
// ============================================================================

async function loadConversation(cid: string): Promise<void> {
  try {
    const history = await fetchConversationHistory(cid);
    if (!history) return;

    if (!currentVisitorName && history.conversation_name) {
      currentVisitorName = history.conversation_name;
      if (visitorNameInput) visitorNameInput.value = currentVisitorName;
      try {
        localStorage.setItem("prernova_visitor_name", currentVisitorName);
      } catch {
        // Ignore storage errors
      }
    }

    if (!history.messages || history.messages.length === 0) return;

    if (introCard) {
      introCard.style.display = "none";
    }

    history.messages.forEach((msg: Message) => {
      renderHistoricalMessage(msg);
    });

    scrollToBottom();
  } catch (err) {
    console.warn("Could not load historical conversation:", err);
  }
}

async function handleReset(): Promise<void> {
  if (abortController) {
    abortController.abort();
  }
  isGenerating = false;

  try {
    const newCid = await resetConversation();
    persistConversationId(newCid);

    renderedMessageKeys.clear();

    // Clear messages from UI and restore intro card
    if (messagesContainer) {
      const allMsgs = messagesContainer.querySelectorAll(".msg");
      allMsgs.forEach((m) => m.remove());
    }

    if (introCard) {
      introCard.style.display = "flex";
    }

    focusComposer();
    updateSendButtonState();
  } catch (err) {
    console.error("Failed to reset conversation:", err);
  }
}

function startPolling(): void {
  if (pollIntervalId) window.clearTimeout(pollIntervalId);

  const checkPoll = async () => {
    if (!conversationId || isGenerating) {
      pollIntervalId = window.setTimeout(checkPoll, 10000);
      return;
    }

    const idleMinutes = (Date.now() - lastActivityTime) / 60000;
    const intervalMs = idleMinutes > 5 ? 60000 : 10000;

    try {
      const history = await fetchConversationHistory(conversationId);
      if (history && history.messages) {
        for (const msg of history.messages) {
          if (msg.role === "human") {
            const msgKey = `${msg.id || ""}_${msg.created_at || ""}_${msg.role}_${msg.content.slice(0, 30)}`;
            if (!renderedMessageKeys.has(msgKey)) {
              renderHistoricalMessage(msg);
              scrollToBottom();
            }
          }
        }
      }
    } catch {
      // Quiet poll failure
    }

    pollIntervalId = window.setTimeout(checkPoll, intervalMs);
  };

  pollIntervalId = window.setTimeout(checkPoll, 10000);
}

// ============================================================================
// DEEP LINKING (?q=1, ?q=Q1, #faq=1)
// ============================================================================

function checkDeepLink(): void {
  const urlParams = new URLSearchParams(window.location.search);
  const qParam = urlParams.get("q");

  if (qParam) {
    const cleanNumber = qParam.replace(/^q/i, "");
    if (/^\d{1,2}$/.test(cleanNumber)) {
      window.history.replaceState({}, "", window.location.pathname);
      submitMessage(`Q${cleanNumber}`);
      return;
    }
  }

  const hash = window.location.hash;
  const hashMatch = /#faq=(\d{1,2})/.exec(hash) || /#q=(\d{1,2})/.exec(hash);
  if (hashMatch) {
    window.history.replaceState({}, "", window.location.pathname);
    submitMessage(`Q${hashMatch[1]}`);
  }
}
