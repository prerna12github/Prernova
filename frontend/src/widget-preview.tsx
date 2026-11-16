import React from "react";
import { createRoot } from "react-dom/client";
import { PrernovaWidget } from "./widget/PrernovaWidget";
import { ChatPanel } from "./widget/ChatPanel";
import { RobotAvatar } from "./widget/RobotAvatar";

const PortfolioPreview: React.FC = () => {
  const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const noAnim = params.has("noanim");
  const forceClosed = params.has("closed");
  const showKeyboard = params.has("keyboard");
  const demoThinking = params.has("demo_thinking");

  // Demonstration state for verifying the thinking indicator without duplication
  const thinkingMessages = [
    {
      id: "msg_user_1",
      role: "visitor" as const,
      content: "What is Prerna working on?",
      created_at: new Date().toISOString(),
    },
  ];

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#FFF8F1",
        color: "#242424",
        fontFamily: "system-ui, -apple-system, sans-serif",
        position: "relative",
      }}
    >
      {/* Portfolio Mock Navbar */}
      <nav
        style={{
          height: "64px",
          borderBottom: "1px solid #DEDEDE",
          background: "rgba(255, 248, 241, 0.94)",
          backdropFilter: "blur(8px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 24px",
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontWeight: "700", fontSize: "17px", letterSpacing: "-0.01em" }}>
            Prerna Kumari Sharma
          </span>
          <span style={{ fontSize: "11px", color: "#6F6F6F", fontFamily: "monospace" }}>
            [MCA @ KGEC · WBJECA 62]
          </span>
        </div>
        <div style={{ display: "flex", gap: "20px", fontSize: "13px", color: "#5C5C5C" }}>
          <span>About</span>
          <span>Projects</span>
          <span>Skills</span>
          <span style={{ color: "#B11F4B", fontWeight: "600" }}>Contact</span>
        </div>
      </nav>

      {/* Hero Section Mock */}
      <header style={{ maxWidth: "860px", margin: "0 auto", padding: "48px 20px 40px" }}>
        <div
          style={{
            display: "inline-block",
            fontSize: "12px",
            fontFamily: "monospace",
            color: "#B11F4B",
            background: "rgba(177, 31, 75, 0.08)",
            padding: "4px 10px",
            borderRadius: "4px",
            marginBottom: "16px",
          }}
        >
          MCA STUDENT @ KGEC · WBJECA RANK 62
        </div>
        <h1
          style={{
            fontSize: "36px",
            fontWeight: "700",
            lineHeight: 1.2,
            margin: "0 0 16px 0",
            letterSpacing: "-0.02em",
          }}
        >
          Building agentic AI workflows, machine learning models & resilient web systems.
        </h1>
        <p style={{ fontSize: "16px", color: "#5C5C5C", lineHeight: "1.6", margin: "0 0 28px 0" }}>
          Explore my academic background, featured engineering projects in LangGraph, MobileNetV2 accident detection, and distributed FastAPI platforms.
        </p>

        {/* Mock Project Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "16px" }}>
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #DEDEDE",
              borderRadius: "12px",
              padding: "18px",
              boxShadow: "0 4px 16px rgba(0,0,0,0.04)",
            }}
          >
            <span style={{ fontSize: "11px", fontFamily: "monospace", color: "#B11F4B" }}>FEATURED PROJECT</span>
            <h3 style={{ margin: "6px 0", fontSize: "16px", fontWeight: "700" }}>Agentic Literature Review Assistant</h3>
            <p style={{ margin: 0, fontSize: "13px", color: "#6F6F6F" }}>Multi-agent workflow using LangGraph, MiniLM embeddings for contradiction clustering, and Gemini API.</p>
          </div>
        </div>
      </header>

      {/* Embedded Floating Prernova Widget (or Demo Thinking Mode) */}
      {demoThinking ? (
        <div className={`pnova-scope ${noAnim ? "pnova-no-anim" : ""}`}>
          <div className="pnova-widget-container">
            <ChatPanel
              isOpen={true}
              onClose={() => {}}
              onMinimize={() => {}}
              messages={thinkingMessages}
              onSendMessage={() => {}}
              onResetConversation={() => {}}
              isGenerating={true}
              robotState="thinking"
              statusText="Prernova is thinking..."
            />
            <div className="pnova-launcher-btn is-active">
              <RobotAvatar size="md" state="thinking" />
            </div>
          </div>
        </div>
      ) : (
        <PrernovaWidget defaultOpen={!forceClosed} className={(noAnim ? "pnova-no-anim " : "") + (showKeyboard ? "pnova-keyboard-open " : "")} />
      )}

      {/* Mobile Keyboard Simulation Overlay if requested */}
      {showKeyboard && (
        <div
          id="mock-virtual-keyboard"
          style={{
            position: "fixed",
            bottom: 0,
            left: 0,
            right: 0,
            height: "280px",
            background: "#D1D5DB",
            borderTop: "1px solid #9CA3AF",
            zIndex: 100000,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            boxShadow: "0 -4px 16px rgba(0,0,0,0.15)",
          }}
        >
          <div style={{ fontSize: "12px", fontFamily: "monospace", color: "#4B5563" }}>
            VIRTUAL KEYBOARD SIMULATION (Height: 280px)
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            {["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"].map((k) => (
              <div
                key={k}
                style={{
                  width: "30px",
                  height: "38px",
                  background: "#FFFFFF",
                  borderRadius: "5px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: "600",
                  fontSize: "14px",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.2)",
                }}
              >
                {k}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            {["A", "S", "D", "F", "G", "H", "J", "K", "L"].map((k) => (
              <div
                key={k}
                style={{
                  width: "30px",
                  height: "38px",
                  background: "#FFFFFF",
                  borderRadius: "5px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: "600",
                  fontSize: "14px",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.2)",
                }}
              >
                {k}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: "6px", width: "320px", justifyContent: "space-between" }}>
            <div
              style={{
                width: "42px",
                height: "38px",
                background: "#9CA3AF",
                borderRadius: "5px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFFFFF",
                fontSize: "12px",
              }}
            >
              123
            </div>
            <div
              style={{
                flex: 1,
                margin: "0 6px",
                height: "38px",
                background: "#FFFFFF",
                borderRadius: "5px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#6B7280",
                fontSize: "13px",
              }}
            >
              space
            </div>
            <div
              style={{
                width: "60px",
                height: "38px",
                background: "#B11F4B",
                borderRadius: "5px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFFFFF",
                fontSize: "12px",
                fontWeight: "600",
              }}
            >
              Send
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <PortfolioPreview />
    </React.StrictMode>
  );
}
