import React, { useState, useEffect, useRef } from "react";
import { RobotLauncher } from "./RobotLauncher";
import { ChatPanel } from "./ChatPanel";
import { RobotState } from "./RobotAvatar";
import {
  MessageItem,
  getStoredConversationId,
  setStoredConversationId,
  fetchConversationHistory,
  resetConversation,
  streamChatMessage,
} from "./api";
import "./styles/prernova.css";

export interface PrernovaWidgetProps {
  className?: string;
  defaultOpen?: boolean;
  apiBaseUrl?: string;
  visitorName?: string;
}

export const PrernovaWidget: React.FC<PrernovaWidgetProps> = ({
  className = "",
  defaultOpen = false,
  apiBaseUrl = (import.meta as any).env?.VITE_PRENOVA_API_URL || "",
  visitorName,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [isMinimized, setIsMinimized] = useState(false);
  const [robotState, setRobotState] = useState<RobotState>("idle");
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusText, setStatusText] = useState("Prernova is thinking...");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  // Body scroll lock on mobile when chat is open
  useEffect(() => {
    if (typeof window === "undefined") return;

    const isMobile = window.innerWidth <= 640;
    if (isOpen && isMobile) {
      const originalOverflow = document.body.style.overflow;
      const originalTouchAction = document.body.style.touchAction;
      document.body.style.overflow = "hidden";
      document.body.style.touchAction = "none";

      return () => {
        document.body.style.overflow = originalOverflow;
        document.body.style.touchAction = originalTouchAction;
      };
    }
  }, [isOpen]);

  // Load existing conversation on mount if available
  useEffect(() => {
    const existingCid = getStoredConversationId();
    if (existingCid) {
      setConversationId(existingCid);
      setStoredConversationId(existingCid);
      fetchConversationHistory(existingCid, apiBaseUrl)
        .then((history) => {
          if (history && history.length > 0) {
            setMessages(history);
          }
        })
        .catch(() => {
          // If previous conversation cannot be loaded, it will be recreated on first message
        });
    }
  }, [apiBaseUrl]);

  const handleToggle = () => {
    if (isOpen) {
      setIsOpen(false);
      setIsMinimized(false);
      if (robotState !== "thinking" && robotState !== "responding") {
        setRobotState("idle");
      }
    } else {
      setIsOpen(true);
      setIsMinimized(false);
      if (robotState === "idle") {
        setRobotState("listening");
      }
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    setIsMinimized(false);
    if (robotState !== "thinking" && robotState !== "responding") {
      setRobotState("idle");
    }
  };

  const handleMinimize = () => {
    setIsOpen(false);
    setIsMinimized(true);
  };

  const handleResetConversation = async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setIsGenerating(false);
    setErrorMessage(null);
    setRobotState("idle");
    try {
      const newCid = await resetConversation(apiBaseUrl);
      setConversationId(newCid);
      setStoredConversationId(newCid);
      setMessages([]);
    } catch {
      // Local fallback reset
      setMessages([]);
      const fallbackCid = `cid_${Date.now()}`;
      setConversationId(fallbackCid);
      setStoredConversationId(fallbackCid);
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || isGenerating) return;

    setErrorMessage(null);
    const userMsgId = `msg_${Date.now()}_v`;
    const userMsg: MessageItem = {
      id: userMsgId,
      role: "visitor",
      content: text,
      created_at: new Date().toISOString(),
    };

    // Only add the user's message; do NOT add an empty assistant placeholder.
    // ChatPanel renders exactly one row for the pending assistant response.
    setMessages((prev) => [...prev, userMsg]);
    setIsGenerating(true);
    setStatusText("Prernova is thinking...");
    setRobotState("thinking");

    abortControllerRef.current = new AbortController();

    const botMsgId = `msg_${Date.now()}_a`;
    let accumulatedContent = "";
    let messageInserted = false;
    let receivedInstant = false;

    await streamChatMessage({
      apiBaseUrl,
      message: text,
      conversationId,
      name: visitorName,
      signal: abortControllerRef.current.signal,
      callbacks: {
        onStatus: (status) => {
          setStatusText(status);
        },
        onDelta: (delta) => {
          if (receivedInstant) return;
          accumulatedContent += delta;
          setRobotState("responding");

          if (!messageInserted) {
            messageInserted = true;
            // Now that content has started arriving, insert the assistant message row
            const newBotMsg: MessageItem = {
              id: botMsgId,
              role: "avatar",
              content: accumulatedContent,
              created_at: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, newBotMsg]);
          } else {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botMsgId ? { ...m, content: accumulatedContent } : m,
              ),
            );
          }
        },
        onInstant: (instantData) => {
          if (instantData?.conversation_id) {
            setConversationId(instantData.conversation_id);
            setStoredConversationId(instantData.conversation_id);
          }
          receivedInstant = true;
          accumulatedContent = instantData.content;
          setRobotState("responding");

          if (!messageInserted) {
            messageInserted = true;
            const newBotMsg: MessageItem = {
              id: botMsgId,
              role: "avatar",
              content: accumulatedContent,
              created_at: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, newBotMsg]);
          } else {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botMsgId ? { ...m, content: accumulatedContent } : m,
              ),
            );
          }
        },
        onDone: (doneData) => {
          if (doneData?.conversation_id) {
            setConversationId(doneData.conversation_id);
            setStoredConversationId(doneData.conversation_id);
          }
          setIsGenerating(false);
          setRobotState("idle");
          const finalContent = doneData?.content || accumulatedContent;

          if (!messageInserted && finalContent.trim()) {
            messageInserted = true;
            const newBotMsg: MessageItem = {
              id: botMsgId,
              role: "avatar",
              content: finalContent,
              needs_attention: doneData?.needs_attention,
              tool_calls: doneData?.tool_calls,
              created_at: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, newBotMsg]);
          } else {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botMsgId
                  ? {
                      ...m,
                      content: finalContent,
                      needs_attention: doneData?.needs_attention,
                      tool_calls: doneData?.tool_calls,
                    }
                  : m,
              ),
            );
          }
        },
        onError: (err) => {
          setIsGenerating(false);
          setRobotState("error");
          setErrorMessage(err);
          // If no content was accumulated, ensure no empty assistant bubble remains
          if (!accumulatedContent.trim()) {
            setMessages((prev) => prev.filter((m) => m.id !== botMsgId));
          }
          setTimeout(() => {
            setRobotState("idle");
          }, 3000);
        },
      },
    });
  };

  const mobileOpenClass = isOpen ? "pnova-mobile-open" : "";

  return (
    <div className={`pnova-scope ${mobileOpenClass} ${className}`}>
      <div className="pnova-widget-container">
        {/* Floating Chat Panel */}
        <ChatPanel
          isOpen={isOpen}
          onClose={handleClose}
          onMinimize={handleMinimize}
          messages={messages}
          onSendMessage={handleSendMessage}
          onResetConversation={handleResetConversation}
          isGenerating={isGenerating}
          robotState={robotState}
          statusText={statusText}
          errorMessage={errorMessage}
        />

        {/* Floating Robot Launcher */}
        <RobotLauncher
          isOpen={isOpen}
          onToggle={handleToggle}
          robotState={isMinimized ? "idle" : robotState}
        />
      </div>
    </div>
  );
};

export default PrernovaWidget;
