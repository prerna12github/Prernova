export interface PublicConfig {
  owner_name: string;
  model: string;
}

export interface Message {
  id?: number;
  conversation_id: string;
  conversation_name?: string | null;
  role: "visitor" | "avatar" | "human";
  content: string;
  tool_calls?: any;
  needs_attention?: boolean;
  read?: boolean;
  created_at?: string;
}

export interface ConversationHistory {
  conversation_id: string;
  conversation_name?: string | null;
  messages: Message[];
}

export interface AdminConversationSummary {
  conversation_id: string;
  conversation_name: string | null;
  last_message: string;
  last_message_at: string;
  started_at: string;
  last_role: "visitor" | "avatar" | "human";
  is_unread: boolean;
  needs_attention: boolean;
  message_count: number;
}

export interface ToolCallData {
  tool: string;
  status: "calling" | "completed";
  detail: string;
}

const API_BASE_URL = (
  (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_PRENOVA_API_URL || ""
)
  .trim()
  .replace(/\/+$/, "");

export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp("(^|;\\s*)(" + name + ")=([^;]*)"));
  return match ? decodeURIComponent(match[3]) : null;
}

export function setCookie(name: string, value: string, days = 365): void {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  const secureFlag =
    typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${secureFlag}`;
}

export function deleteCookie(name: string): void {
  const secureFlag =
    typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax${secureFlag}`;
}

export async function fetchConfig(): Promise<PublicConfig> {
  const res = await fetch(getApiUrl("/api/config"), { credentials: "include" });
  if (!res.ok) throw new Error("Failed to load config");
  return res.json();
}

export async function resetConversation(): Promise<string> {
  const res = await fetch(getApiUrl("/api/conversations/reset"), {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to reset conversation");
  const data = await res.json();
  return data.conversation_id;
}

export async function fetchConversationHistory(cid: string): Promise<ConversationHistory> {
  const res = await fetch(getApiUrl(`/api/conversations/${encodeURIComponent(cid)}`), {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to fetch conversation history");
  return res.json();
}

export async function updateVisitorName(cid: string, name: string): Promise<void> {
  await fetch(getApiUrl(`/api/conversations/${encodeURIComponent(cid)}/name`), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ name }),
  });
}

export interface StreamChatCallbacks {
  onStatus?: (status: string) => void;
  onToolCall?: (data: ToolCallData) => void;
  onDelta?: (delta: string) => void;
  onInstant?: (data: { content: string; faq: number; conversation_id?: string }) => void;
  onDone?: (data: { content: string; needs_attention: boolean; tool_calls: any[]; conversation_id?: string }) => void;
  onError?: (err: string) => void;
}

export async function streamChatMessage(
  message: string,
  conversationId: string | null,
  name: string | null,
  callbacks: StreamChatCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(getApiUrl("/api/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      message,
      conversation_id: conversationId,
      name,
    }),
    signal,
  });

  if (res.status === 429) {
    const errorData = await res.json().catch(() => ({}));
    const err = errorData.detail || "You're sending messages too quickly. Please wait a moment.";
    callbacks.onError?.(err);
    return;
  }

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const err = errorData.detail || `Server error: ${res.status}`;
    callbacks.onError?.(err);
    return;
  }

  if (!res.body) {
    callbacks.onError?.("No response body received from server.");
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n\n");
    buffer = lines.pop() || "";

    for (const chunk of lines) {
      if (!chunk.trim()) continue;

      let eventType = "message";
      let dataText = "";

      const rawLines = chunk.split("\n");
      for (const line of rawLines) {
        if (line.startsWith("event: ")) {
          eventType = line.slice(7).trim();
        } else if (line.startsWith("data: ")) {
          dataText = line.slice(6);
        }
      }

      if (!dataText) continue;

      try {
        const parsed = JSON.parse(dataText);
        if (eventType === "delta") {
          callbacks.onDelta?.(parsed);
        } else if (eventType === "status") {
          callbacks.onStatus?.(parsed);
        } else if (eventType === "tool_call") {
          callbacks.onToolCall?.(parsed);
        } else if (eventType === "instant") {
          callbacks.onInstant?.(parsed);
        } else if (eventType === "done") {
          callbacks.onDone?.(parsed);
        } else if (eventType === "error") {
          callbacks.onError?.(parsed);
        }
      } catch (e) {
        // Fallback for raw string data
        if (eventType === "delta") {
          callbacks.onDelta?.(dataText);
        }
      }
    }
  }
}

// --- Admin APIs ---

export async function checkAdminAuth(): Promise<{ authenticated: boolean; owner_name?: string }> {
  const res = await fetch(getApiUrl("/admin/me"), { credentials: "include" });
  if (!res.ok) return { authenticated: false };
  return res.json();
}

export async function adminLogin(password: string): Promise<{ authenticated: boolean; owner_name?: string }> {
  const res = await fetch(getApiUrl("/admin/login"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Authentication failed");
  }
  return res.json();
}

export async function adminLogout(): Promise<void> {
  await fetch(getApiUrl("/admin/logout"), {
    method: "POST",
    credentials: "include",
  });
}

export async function fetchAdminConversations(): Promise<AdminConversationSummary[]> {
  const res = await fetch(getApiUrl("/api/admin/conversations"), {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to load admin conversations");
  return res.json();
}

export async function openAdminConversation(cid: string): Promise<ConversationHistory> {
  const res = await fetch(getApiUrl(`/api/admin/conversations/${encodeURIComponent(cid)}`), {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to open conversation");
  return res.json();
}

export async function sendAdminReply(cid: string, content: string): Promise<Message> {
  const res = await fetch(getApiUrl(`/api/admin/conversations/${encodeURIComponent(cid)}/reply`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ content }),
  });
  if (!res.ok) throw new Error("Failed to send reply");
  return res.json();
}

export async function resolveAdminConversation(cid: string): Promise<void> {
  const res = await fetch(getApiUrl(`/api/admin/conversations/${encodeURIComponent(cid)}/resolve`), {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) throw new Error("Failed to resolve conversation");
}
