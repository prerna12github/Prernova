import React, { useState, useRef, useEffect } from "react";
import { RobotAvatar, RobotState } from "./RobotAvatar";
import { FormattedMessage } from "./FormattedMessage";
import { MessageItem } from "./api";

export interface ChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onMinimize: () => void;
  messages: MessageItem[];
  onSendMessage: (text: string) => void;
  onResetConversation: () => void;
  isGenerating: boolean;
  robotState: RobotState;
  statusText?: string;
  errorMessage?: string | null;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  isOpen,
  onClose,
  onMinimize,
  messages,
  onSendMessage,
  onResetConversation,
  isGenerating,
  robotState,
  statusText = "Prernova is thinking...",
  errorMessage = null,
}) => {
  const [inputText, setInputText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const suggestedQuestions = [
    "What is Prerna working on?",
    "Tell me about her AI projects.",
    "What technologies does she use?",
    "Explain her Agentic Literature Review Assistant.",
    "Tell me about her education.",
  ];

  // Auto-scroll to bottom on new messages or generation updates
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isGenerating, statusText, errorMessage]);

  // Focus textarea when panel opens
  useEffect(() => {
    if (isOpen && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isOpen]);

  // Escape key handler to close panel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isGenerating) return;
    onSendMessage(trimmed);
    setInputText("");
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSelectSuggested = (q: string) => {
    if (isGenerating) return;
    onSendMessage(q);
  };

  if (!isOpen) return null;

  // Check if the current assistant response has already started streaming into messages
  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;
  const isStreamingCurrentAvatarResponse = isGenerating && lastMessage?.role === "avatar" && !!lastMessage.content;
  const isWaitingForFirstToken = isGenerating && (!lastMessage || lastMessage.role !== "avatar" || !lastMessage.content);

  return (
    <div
      className="pnova-chat-panel"
      role="dialog"
      aria-label="Prernova AI Digital Twin Chat"
      aria-modal="true"
    >
      {/* Header */}
      <header className="pnova-header">
        <div className="pnova-brand-group">
          <RobotAvatar size="sm" state={robotState} />
          <div className="pnova-header-info">
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span className="pnova-header-title">PRENOVA</span>
              <span
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "50%",
                  background: "#48B896",
                  boxShadow: "0 0 5px #48B896",
                }}
                title="Online"
              />
            </div>
            <span className="pnova-header-sub">PRERNA'S DIGITAL TWIN</span>
          </div>
        </div>

        <div className="pnova-header-actions">
          <button
            type="button"
            className="pnova-btn-icon"
            onClick={onResetConversation}
            title="Start new conversation"
            aria-label="Start new conversation"
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
              <path d="M19.7 4.5v3.3h-3.3" />
            </svg>
          </button>

          <button
            type="button"
            className="pnova-btn-icon"
            onClick={onMinimize}
            title="Minimize"
            aria-label="Minimize chat panel"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="5" y1="12" x2="19" y2="12" strokeLinecap="round" />
            </svg>
          </button>

          <button
            type="button"
            className="pnova-btn-icon"
            onClick={onClose}
            title="Close"
            aria-label="Close chat panel"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </header>

      {/* Conversation Area */}
      <div className="pnova-body" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="pnova-welcome">
            <div className="pnova-welcome-robot-wrap">
              <RobotAvatar size="lg" state={robotState} />
            </div>
            <h3>Hello, I'm Prernova.</h3>
            <p>
              I'm Prernova, Prerna's digital twin. Ask me about Prerna's projects,
              skills, technical interests, and the things she's building.
            </p>

            <div className="pnova-suggest-title">Suggested questions</div>
            <div className="pnova-suggest-list">
              {suggestedQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="pnova-suggest-item"
                  onClick={() => handleSelectSuggested(q)}
                >
                  <span>{q}</span>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="9 18 15 12 9 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, index) => {
            // Never render an empty assistant placeholder
            if (msg.role === "avatar" && !msg.content.trim()) return null;

            const isLastAvatarMsg = msg.role === "avatar" && index === messages.length - 1;

            return (
              <div
                key={msg.id}
                className={`pnova-msg ${
                  msg.role === "visitor" ? "pnova-msg--visitor" : "pnova-msg--avatar"
                }`}
              >
                {msg.role === "visitor" ? (
                  <div className="pnova-visitor-badge">V</div>
                ) : (
                  <RobotAvatar
                    size="sm"
                    state={isStreamingCurrentAvatarResponse && isLastAvatarMsg ? "responding" : "idle"}
                  />
                )}
                <div className="pnova-msg-content">
                  <div className="pnova-bubble">
                    {msg.role === "avatar" ? (
                      <FormattedMessage content={msg.content} />
                    ) : (
                      <div style={{ whiteSpace: "pre-wrap" }}>{msg.content}</div>
                    )}
                  </div>

                  {msg.needs_attention && (
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                        marginTop: "6px",
                        padding: "3px 8px",
                        borderRadius: "6px",
                        background: "rgba(229, 166, 35, 0.12)",
                        border: "1px solid rgba(229, 166, 35, 0.25)",
                        fontSize: "11px",
                        color: "#E5A623",
                      }}
                    >
                      <span>⚡ Forwarded to Prerna's attention</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Thinking Indicator: EXACTLY ONE row rendered only while waiting for initial tokens */}
        {isWaitingForFirstToken && (
          <div className="pnova-msg pnova-msg--avatar">
            <RobotAvatar size="sm" state="thinking" />
            <div className="pnova-msg-content">
              <div className="pnova-bubble">
                <span className="pnova-typing">
                  <span className="pnova-typing-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                  {statusText}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Error message */}
        {errorMessage && (
          <div
            style={{
              padding: "10px 14px",
              borderRadius: "8px",
              background: "rgba(239, 68, 68, 0.1)",
              border: "1px solid rgba(239, 68, 68, 0.25)",
              color: "#EF4444",
              fontSize: "12px",
              lineHeight: "1.4",
            }}
          >
            {errorMessage}
          </div>
        )}
      </div>

      {/* Composer */}
      <footer className="pnova-composer-dock">
        <form className="pnova-composer-form" onSubmit={handleSubmit}>
          <textarea
            ref={textareaRef}
            className="pnova-textarea"
            rows={1}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleTextareaKeyDown}
            placeholder="Ask Prernova something about Prerna..."
            disabled={isGenerating}
          />
          <button
            type="submit"
            className="pnova-send-btn"
            disabled={!inputText.trim() || isGenerating}
            aria-label="Send message"
            title="Send"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="19" x2="12" y2="5" />
              <polyline points="5 12 12 5 19 12" />
            </svg>
          </button>
        </form>

        <div className="pnova-composer-footer">
          <span>Enter sends · Shift+Enter newline</span>
          <span>Verified against Prerna's work</span>
        </div>
      </footer>
    </div>
  );
};

export default ChatPanel;
