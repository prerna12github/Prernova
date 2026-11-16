import { marked } from "marked";
import {
  checkAdminAuth,
  adminLogin,
  adminLogout,
  fetchAdminConversations,
  openAdminConversation,
  sendAdminReply,
  resolveAdminConversation,
  AdminConversationSummary,
  Message,
} from "./api";
import { createRobotAvatar } from "./components/RobotAvatar";

marked.setOptions({
  gfm: true,
  breaks: true,
});

// Elements
const htmlEl = document.documentElement;
const themeToggleBtn = document.getElementById("themeToggleBtn") as HTMLButtonElement;
const themeIcon = document.getElementById("themeIcon") as unknown as SVGElement;
const logoutBtn = document.getElementById("logoutBtn") as HTMLButtonElement;
const sessionStatus = document.getElementById("sessionStatus") as HTMLElement;

const loginScreen = document.getElementById("loginScreen") as HTMLElement;
const loginForm = document.getElementById("loginForm") as HTMLFormElement;
const passwordInput = document.getElementById("passwordInput") as HTMLInputElement;
const loginError = document.getElementById("loginError") as HTMLElement;
const loginSubmitBtn = document.getElementById("loginSubmitBtn") as HTMLButtonElement;

const dashboardScreen = document.getElementById("dashboardScreen") as HTMLElement;
const sidebar = document.getElementById("sidebar") as HTMLElement;
const convoList = document.getElementById("convoList") as HTMLElement;
const totalConvoCount = document.getElementById("totalConvoCount") as HTMLElement;
const searchInput = document.getElementById("searchInput") as HTMLInputElement;

const filterAll = document.getElementById("filterAll") as HTMLButtonElement;
const filterUnread = document.getElementById("filterUnread") as HTMLButtonElement;
const filterAttention = document.getElementById("filterAttention") as HTMLButtonElement;

const threadHead = document.getElementById("threadHead") as HTMLElement;
const activeVisitorAvatar = document.getElementById("activeVisitorAvatar") as HTMLElement;
const activeVisitorName = document.getElementById("activeVisitorName") as HTMLElement;
const activeConvoId = document.getElementById("activeConvoId") as HTMLElement;
const threadAttnFlag = document.getElementById("threadAttnFlag") as HTMLElement;
const resolveBtn = document.getElementById("resolveBtn") as HTMLButtonElement;
const emptyThreadState = document.getElementById("emptyThreadState") as HTMLElement;
const threadInner = document.getElementById("threadInner") as HTMLElement;
const threadScroll = document.getElementById("threadScroll") as HTMLElement;
const adminComposerDock = document.getElementById("adminComposerDock") as HTMLElement;
const adminReplyForm = document.getElementById("adminReplyForm") as HTMLFormElement;
const adminReplyInput = document.getElementById("adminReplyInput") as HTMLTextAreaElement;
const ownerPostingName = document.getElementById("ownerPostingName") as HTMLElement;
const mobileBackBtn = document.getElementById("mobileBackBtn") as HTMLButtonElement;

// State
let ownerName = "Prerna Kumari Sharma";
let conversations: AdminConversationSummary[] = [];
let currentFilter: "all" | "unread" | "attention" = "all";
let activeConversationId: string | null = null;
let pollTimer: number | null = null;

// --- Theme Management ---
function initTheme(): void {
  const savedTheme = localStorage.getItem("avatar-theme") || "light";
  applyTheme(savedTheme);

  themeToggleBtn.addEventListener("click", () => {
    const current = htmlEl.getAttribute("data-theme") || "light";
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
  });
}

function applyTheme(theme: string): void {
  htmlEl.setAttribute("data-theme", theme);
  localStorage.setItem("avatar-theme", theme);
  if (themeIcon) {
    const iconId = theme === "dark" ? "#i-sun" : "#i-moon";
    themeIcon.innerHTML = `<use href="${iconId}"/>`;
  }
}

// --- Initialization ---
async function init(): Promise<void> {
  initTheme();

  // Check auth
  try {
    const auth = await checkAdminAuth();
    if (auth.authenticated) {
      if (auth.owner_name) {
        ownerName = auth.owner_name;
        if (ownerPostingName) ownerPostingName.textContent = ownerName;
      }
      showDashboard();
    } else {
      showLogin();
    }
  } catch {
    showLogin();
  }

  // Event Listeners
  loginForm.addEventListener("submit", handleLogin);
  logoutBtn.addEventListener("click", handleLogout);
  searchInput.addEventListener("input", renderConversationList);

  filterAll.addEventListener("click", () => setFilter("all"));
  filterUnread.addEventListener("click", () => setFilter("unread"));
  filterAttention.addEventListener("click", () => setFilter("attention"));

  resolveBtn.addEventListener("click", handleResolve);
  adminReplyForm.addEventListener("submit", handleSendReply);

  adminReplyInput.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendReply(e);
    }
  });

  mobileBackBtn.addEventListener("click", () => {
    sidebar.classList.remove("is-hidden");
  });

  window.addEventListener("keydown", handleKeyNavigation);
}

// --- Login & Session ---
async function handleLogin(e: Event): Promise<void> {
  e.preventDefault();
  const password = passwordInput.value;
  if (!password) return;

  loginSubmitBtn.disabled = true;
  loginError.style.display = "none";

  try {
    const res = await adminLogin(password);
    if (res.authenticated) {
      if (res.owner_name) {
        ownerName = res.owner_name;
        if (ownerPostingName) ownerPostingName.textContent = ownerName;
      }
      showDashboard();
    } else {
      loginError.textContent = "Authentication failed.";
      loginError.style.display = "block";
    }
  } catch (err: any) {
    loginError.textContent = err.message || "Network error. Please try again.";
    loginError.style.display = "block";
  } finally {
    loginSubmitBtn.disabled = false;
  }
}

async function handleLogout(): Promise<void> {
  try {
    await adminLogout();
  } catch {
    // Continue cleanup
  }
  showLogin();
}

function showLogin(): void {
  if (pollTimer) clearInterval(pollTimer);
  loginScreen.style.display = "flex";
  dashboardScreen.style.display = "none";
  logoutBtn.style.display = "none";
  sessionStatus.textContent = "Unauthenticated";
  passwordInput.value = "";
  passwordInput.focus();
}

function showDashboard(): void {
  loginScreen.style.display = "none";
  dashboardScreen.style.display = "flex";
  logoutBtn.style.display = "inline-flex";
  sessionStatus.textContent = "Secure session";
  loadConversations();
  startPolling();
}

// --- Inbox & Conversations ---
async function loadConversations(): Promise<void> {
  try {
    const list = await fetchAdminConversations();
    conversations = list;
    totalConvoCount.textContent = String(conversations.length);
    renderConversationList();
  } catch (err) {
    console.warn("Could not load admin conversations:", err);
  }
}

function setFilter(filter: "all" | "unread" | "attention"): void {
  currentFilter = filter;
  filterAll.classList.toggle("is-on", filter === "all");
  filterUnread.classList.toggle("is-on", filter === "unread");
  filterAttention.classList.toggle("is-on", filter === "attention");
  renderConversationList();
}

function renderConversationList(): void {
  const query = searchInput.value.toLowerCase().trim();

  const filtered = conversations.filter((c) => {
    if (currentFilter === "unread" && !c.is_unread) return false;
    if (currentFilter === "attention" && !c.needs_attention) return false;
    if (query) {
      const matchName = (c.conversation_name || "").toLowerCase().includes(query);
      const matchId = c.conversation_id.toLowerCase().includes(query);
      const matchLast = (c.last_message || "").toLowerCase().includes(query);
      return matchName || matchId || matchLast;
    }
    return true;
  });

  convoList.innerHTML = "";

  if (filtered.length === 0) {
    convoList.innerHTML = `
      <div style="padding:var(--space-6);text-align:center;color:var(--text-faint);font-size:var(--text-xs);font-family:var(--font-mono)">
        No conversations found
      </div>
    `;
    return;
  }

  filtered.forEach((c) => {
    const item = document.createElement("div");
    item.className = "convo-item";
    if (c.conversation_id === activeConversationId) item.classList.add("is-active");
    if (c.is_unread) item.classList.add("is-unread");
    if (c.needs_attention) item.classList.add("is-attention");

    const initials = getInitials(c.conversation_name || "Visitor");
    const name = escapeHtml(c.conversation_name || "Visitor");
    const preview = escapeHtml(c.last_message || "No messages yet");
    const timeStr = formatRelativeTime(c.last_message_at);

    item.innerHTML = `
      <div class="avatar avatar-initials" style="width:34px;height:34px;font-size:var(--text-3xs)">${initials}</div>
      <div class="convo-main">
        <div class="convo-name">${name}</div>
        <div class="convo-preview">${preview}</div>
      </div>
      <div class="convo-side">
        <span class="convo-time">${timeStr}</span>
        ${c.needs_attention ? `<span class="badge badge--amber" style="padding:1px 6px;font-size:9px">Needs you</span>` : ""}
        ${c.is_unread ? `<span class="badge badge--mint" style="padding:1px 6px;font-size:9px">Unread</span>` : ""}
      </div>
    `;

    item.addEventListener("click", () => {
      selectConversation(c.conversation_id);
    });

    convoList.appendChild(item);
  });
}

// --- Thread View ---
async function selectConversation(cid: string): Promise<void> {
  activeConversationId = cid;
  renderConversationList();

  // Mobile layout switch
  if (window.innerWidth <= 768) {
    sidebar.classList.add("is-hidden");
  }

  emptyThreadState.style.display = "none";
  threadHead.style.display = "flex";
  threadInner.style.display = "flex";
  adminComposerDock.style.display = "block";

  try {
    const detail = await openAdminConversation(cid);
    const local = conversations.find((c) => c.conversation_id === cid);
    const needsAttention = local ? local.needs_attention : false;
    renderThread(detail.conversation_id, detail.conversation_name ?? null, needsAttention, detail.messages);

    // Update local state: opened means read & attention cleared in db
    if (local) {
      local.is_unread = false;
      local.needs_attention = false;
      renderConversationList();
    }
  } catch (err: any) {
    alert(`Could not open conversation: ${err.message || String(err)}`);
  }
}

function renderThread(cid: string, name: string | null, needsAttention: boolean, messages: Message[]): void {
  const visitorName = name || "Visitor";
  activeVisitorName.textContent = visitorName;
  activeVisitorAvatar.textContent = getInitials(visitorName);
  activeConvoId.textContent = cid;

  if (needsAttention) {
    threadAttnFlag.style.display = "inline-flex";
    resolveBtn.style.display = "inline-flex";
  } else {
    threadAttnFlag.style.display = "none";
    resolveBtn.style.display = "none";
  }

  threadInner.innerHTML = "";

  for (const m of messages) {
    if (m.role === "visitor") {
      const row = document.createElement("div");
      row.className = "msg msg--visitor";
      row.innerHTML = `
        <div class="msg-content">
          <div class="bubble">${escapeHtml(m.content)}</div>
        </div>
        <div class="avatar avatar-initials" title="${escapeHtml(visitorName)}">${getInitials(visitorName)}</div>
      `;
      threadInner.appendChild(row);
    } else if (m.role === "avatar") {
      const row = document.createElement("div");
      row.className = "msg msg--avatar";
      const robotEl = createRobotAvatar("sm", "idle");
      const htmlContent = marked.parse(m.content) as string;

      const msgContent = document.createElement("div");
      msgContent.className = "msg-content";
      msgContent.innerHTML = `<div class="bubble">${htmlContent}</div>`;
      enhanceCodeBlocks(msgContent);

      row.appendChild(robotEl);
      row.appendChild(msgContent);
      threadInner.appendChild(row);
    } else if (m.role === "human") {
      const row = document.createElement("div");
      row.className = "msg msg--human";
      const htmlContent = marked.parse(m.content) as string;

      const avatarDiv = document.createElement("div");
      avatarDiv.className = "avatar avatar-human";
      avatarDiv.innerHTML = `
        <img src="/assets/avatar-human.png" alt="${escapeHtml(ownerName)}" />
        <span class="avatar-spark"><svg class="icon icon--sm"><use href="#i-spark"/></svg></span>
      `;

      const msgContent = document.createElement("div");
      msgContent.className = "msg-content";
      msgContent.innerHTML = `
        <div class="human-tag">
          <span class="live-dot"></span>
          <span>You (live)</span>
        </div>
        <div class="bubble">${htmlContent}</div>
      `;
      enhanceCodeBlocks(msgContent);

      row.appendChild(avatarDiv);
      row.appendChild(msgContent);
      threadInner.appendChild(row);
    }
  }

  threadScroll.scrollTop = threadScroll.scrollHeight;
  adminReplyInput.focus();
}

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
    copyBtn.addEventListener("click", async () => {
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
        console.error("Failed to copy code:", err);
      }
    });

    pre.insertBefore(header, code);
  });
}

async function handleSendReply(e: Event): Promise<void> {
  e.preventDefault();
  if (!activeConversationId) return;

  const content = adminReplyInput.value.trim();
  if (!content) return;

  adminReplyInput.value = "";

  try {
    const saved = await sendAdminReply(activeConversationId, content);

    // Render new human message
    const row = document.createElement("div");
    row.className = "msg msg--human";

    const avatarDiv = document.createElement("div");
    avatarDiv.className = "avatar avatar-human";
    avatarDiv.innerHTML = `
      <img src="/assets/avatar-human.png" alt="${escapeHtml(ownerName)}" />
      <span class="avatar-spark"><svg class="icon icon--sm"><use href="#i-spark"/></svg></span>
    `;

    const msgContent = document.createElement("div");
    msgContent.className = "msg-content";
    msgContent.innerHTML = `
      <div class="human-tag">
        <span class="live-dot"></span>
        <span>You (live)</span>
      </div>
      <div class="bubble">${marked.parse(saved.content)}</div>
    `;
    enhanceCodeBlocks(msgContent);

    row.appendChild(avatarDiv);
    row.appendChild(msgContent);
    threadInner.appendChild(row);
    threadScroll.scrollTop = threadScroll.scrollHeight;

    // Refresh inbox
    loadConversations();
  } catch (err: any) {
    alert(`Failed to send reply: ${err.message || String(err)}`);
  }
}

async function handleResolve(): Promise<void> {
  if (!activeConversationId) return;

  try {
    await resolveAdminConversation(activeConversationId);
    threadAttnFlag.style.display = "none";
    resolveBtn.style.display = "none";

    const local = conversations.find((c) => c.conversation_id === activeConversationId);
    if (local) {
      local.needs_attention = false;
      renderConversationList();
    }
  } catch (err) {
    console.error("Failed to resolve conversation:", err);
  }
}

// Keyboard navigation (Up/Down arrow keys)
function handleKeyNavigation(e: KeyboardEvent): void {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
    return;
  }

  if (conversations.length === 0) return;

  const currentIndex = conversations.findIndex((c) => c.conversation_id === activeConversationId);

  if (e.key === "ArrowDown") {
    e.preventDefault();
    const nextIndex = currentIndex < conversations.length - 1 ? currentIndex + 1 : 0;
    selectConversation(conversations[nextIndex].conversation_id);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    const prevIndex = currentIndex > 0 ? currentIndex - 1 : conversations.length - 1;
    selectConversation(conversations[prevIndex].conversation_id);
  }
}

// --- Polling ---
function startPolling(): void {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = window.setInterval(async () => {
    if (dashboardScreen.style.display !== "none") {
      await loadConversations();
      if (activeConversationId) {
        try {
          const detail = await openAdminConversation(activeConversationId);
          const local = conversations.find((c) => c.conversation_id === activeConversationId);
          const needsAttention = local ? local.needs_attention : false;
          renderThread(detail.conversation_id, detail.conversation_name ?? null, needsAttention, detail.messages);
        } catch {
          // Quiet poll failure
        }
      }
    }
  }, 10000);
}

// Helpers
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

function formatRelativeTime(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec < 60) return "just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

// Start
window.addEventListener("DOMContentLoaded", init);
