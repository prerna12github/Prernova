/**
 * Prernova Widget API Client
 * Clean SSE streaming, conversation management, and zero-dependency integration.
 */

export interface PublicConfig {
  owner_name: string;
  model: string;
}

export interface MessageItem {
  id: string;
  role: "visitor" | "avatar" | "human";
  content: string;
  created_at?: string;
  tool_calls?: any[];
  needs_attention?: boolean;
}

export interface StreamChatCallbacks {
  onStatus?: (status: string) => void;
  onToolCall?: (data: { tool: string; args: any }) => void;
  onDelta?: (delta: string) => void;
  onInstant?: (data: { content: string; faq: number; conversation_id?: string }) => void;
  onDone?: (data: { content: string; needs_attention: boolean; tool_calls: any[]; conversation_id?: string }) => void;
  onError?: (err: string) => void;
}

export const STORAGE_CID_KEY = "prernova_conversation_id";

function getCookieValue(name: string): string | null {
  try {
    const match = document.cookie.match(new RegExp("(^|;\\s*)(" + name + ")=([^;]*)"));
    return match ? decodeURIComponent(match[3]) : null;
  } catch {
    return null;
  }
}

function setFirstPartyCookie(name: string, value: string, days = 365): void {
  try {
    const expires = new Date(Date.now() + days * 864e5).toUTCString();
    const secureFlag =
      typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${secureFlag}`;
  } catch {
    // Ignore cookie errors in restricted contexts
  }
}

function deleteFirstPartyCookie(name: string): void {
  try {
    const secureFlag =
      typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax${secureFlag}`;
  } catch {
    // Ignore cookie errors in restricted contexts
  }
}

export function getStoredConversationId(): string | null {
  try {
    const localCid = localStorage.getItem(STORAGE_CID_KEY);
    if (localCid) return localCid;
  } catch {
    // Ignore storage errors in restricted contexts
  }
  return getCookieValue("conversation_id");
}

export function setStoredConversationId(cid: string): void {
  try {
    localStorage.setItem(STORAGE_CID_KEY, cid);
  } catch {
    // Ignore storage errors in restricted contexts
  }
  setFirstPartyCookie("conversation_id", cid);
}

export function clearStoredConversationId(): void {
  try {
    localStorage.removeItem(STORAGE_CID_KEY);
  } catch {
    // Ignore
  }
  deleteFirstPartyCookie("conversation_id");
}

function cleanBaseUrl(url?: string): string {
  if (!url) return "";
  return url.replace(/\/+$/, "");
}

/**
 * Fetch public metadata from backend
 */
export async function fetchPublicConfig(baseUrl?: string): Promise<PublicConfig> {
  const root = cleanBaseUrl(baseUrl);
  const res = await fetch(`${root}/api/config`, { credentials: "include" });
  if (!res.ok) throw new Error("Failed to load Prernova configuration");
  return res.json();
}

/**
 * Reset conversation and obtain a fresh UUID from the backend
 */
export async function resetConversation(baseUrl?: string): Promise<string> {
  const root = cleanBaseUrl(baseUrl);
  const res = await fetch(`${root}/api/conversations/reset`, {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Reset failed with status ${res.status}`);
  }
  const data = await res.json();
  if (data?.conversation_id) {
    setStoredConversationId(data.conversation_id);
    return data.conversation_id;
  }
  throw new Error("Invalid reset response format");
}

/**
 * Retrieve message history for existing conversation ID
 */
export async function fetchConversationHistory(
  conversationId: string,
  baseUrl?: string,
): Promise<MessageItem[]> {
  const root = cleanBaseUrl(baseUrl);
  const res = await fetch(
    `${root}/api/conversations/${encodeURIComponent(conversationId)}`,
    { credentials: "include" },
  );
  if (!res.ok) return [];
  const data = await res.json();
  const rawMessages = data.messages || [];
  return rawMessages.map((m: any) => ({
    id: String(m.id || `hist_${Math.random().toString(36).slice(2)}`),
    role: m.role,
    content: m.content || "",
    created_at: m.created_at,
    tool_calls: m.tool_calls,
    needs_attention: m.needs_attention,
  }));
}

/**
 * Stream visitor chat message with SSE handling
 */
export async function streamChatMessage({
  apiBaseUrl,
  message,
  conversationId,
  name,
  callbacks,
  signal,
}: {
  apiBaseUrl?: string;
  message: string;
  conversationId?: string | null;
  name?: string | null;
  callbacks: StreamChatCallbacks;
  signal?: AbortSignal;
}): Promise<void> {
  const root = cleanBaseUrl(apiBaseUrl);
  const endpoint = `${root}/api/chat`;

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({
        message,
        conversation_id: conversationId || undefined,
        name: name || undefined,
      }),
      signal,
    });
  } catch (err: any) {
    if (signal?.aborted) return;
    callbacks.onError?.(
      err?.message || "Could not connect to Prernova backend. Please check network or API URL.",
    );
    return;
  }

  if (res.status === 429) {
    const errorData = await res.json().catch(() => ({}));
    const err =
      errorData.detail ||
      "You're sending messages too quickly. Please wait a moment before sending another message.";
    callbacks.onError?.(err);
    return;
  }

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const err = errorData.detail || `Server returned error (${res.status})`;
    callbacks.onError?.(err);
    return;
  }

  if (!res.body) {
    callbacks.onError?.("No response stream received from Prernova.");
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() || "";

      for (const chunk of chunks) {
        if (!chunk.trim()) continue;

        let eventType = "message";
        let dataText = "";

        const lines = chunk.split("\n");
        for (const line of lines) {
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
            callbacks.onDelta?.(typeof parsed === "string" ? parsed : String(parsed));
          } else if (eventType === "status") {
            callbacks.onStatus?.(typeof parsed === "string" ? parsed : JSON.stringify(parsed));
          } else if (eventType === "tool_call") {
            callbacks.onToolCall?.(parsed);
          } else if (eventType === "instant") {
            callbacks.onInstant?.(parsed);
          } else if (eventType === "done") {
            callbacks.onDone?.(parsed);
          } else if (eventType === "error") {
            callbacks.onError?.(typeof parsed === "string" ? parsed : JSON.stringify(parsed));
          }
        } catch {
          // If JSON parse fails, deliver as raw delta
          if (eventType === "delta") {
            callbacks.onDelta?.(dataText);
          }
        }
      }
    }
  } catch (err: any) {
    if (signal?.aborted) return;
    callbacks.onError?.(err?.message || "Stream interrupted.");
  }
}
