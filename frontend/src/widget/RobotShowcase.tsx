import React from "react";
import { RobotAvatar, RobotState } from "./RobotAvatar";
import "./styles/prernova.css";

export const RobotShowcase: React.FC = () => {
  const allStates: { id: RobotState; label: string; desc: string; color: string }[] = [
    {
      id: "idle",
      label: "Idle",
      desc: "Warm gentle blink, soft blush cheeks, and swaying 5-petal flower antenna.",
      color: "#26BFD8",
    },
    {
      id: "listening",
      label: "Listening",
      desc: "Eyes widen (+15%) and brighten, cheeks glow, antenna perches upright with curiosity.",
      color: "#73ECFF",
    },
    {
      id: "thinking",
      label: "Thinking",
      desc: "Playful alternating scanning twinkle across the warm espresso visor.",
      color: "#3CE0FF",
    },
    {
      id: "responding",
      label: "Responding",
      desc: "Cheerful eye pulsing and happy antenna bobbing while speaking.",
      color: "#3CE0FF",
    },
    {
      id: "success",
      label: "Success",
      desc: "Joyful signal mint arches (#48B896) with warm pink blush highlights.",
      color: "#48B896",
    },
    {
      id: "error",
      label: "Error",
      desc: "Soft apologetic amber eyes (#E88338) and gentle frown curve.",
      color: "#E88338",
    },
  ];

  return (
    <div className="pnova-scope" style={{ minHeight: "100vh", background: "#FFF8F1", padding: "40px 24px" }}>
      <div style={{ maxWidth: "1040px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "36px" }}>
        
        {/* Header */}
        <header style={{ borderBottom: "1px solid #E5D7C5", paddingBottom: "24px" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "rgba(177, 31, 75, 0.08)", color: "#B11F4B", padding: "4px 12px", borderRadius: "9999px", fontSize: "12px", fontWeight: "600", letterSpacing: "0.06em", marginBottom: "12px", fontFamily: "var(--pnova-font-mono)" }}>
            PRERNOVA CHARACTER REDESIGN · WARM COMPANION SHOWCASE
          </div>
          <h1 style={{ fontSize: "32px", fontWeight: "700", margin: "0 0 8px 0", color: "#2B2129", fontFamily: "var(--pnova-font-display)", letterSpacing: "-0.02em" }}>
            Prernova Warm Companion Identity System
          </h1>
          <p style={{ margin: 0, color: "#574B54", fontSize: "15px", maxWidth: "760px", lineHeight: "1.6" }}>
            Adorable, friendly digital companion designed to naturally belong to Prerna's warm portfolio. Features a warm ivory ceramic body, soft blush-pink cheeks, burgundy accents, and a signature 5-petal flower antenna.
          </p>
        </header>

        {/* 1. REVIEW ITEM 1: RobotAvatar in Idle State at md and lg Sizes */}
        <section id="review-idle-sizes" style={{ background: "#FFFFFF", borderRadius: "20px", border: "1px solid #E5D7C5", padding: "28px", boxShadow: "0 4px 18px rgba(34, 27, 36, 0.05)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
            <div>
              <span style={{ fontSize: "11px", fontWeight: "600", color: "#B11F4B", textTransform: "uppercase", letterSpacing: "0.06em", fontFamily: "var(--pnova-font-mono)" }}>Requirement 1</span>
              <h2 style={{ margin: "2px 0 0 0", fontSize: "20px", fontWeight: "700", color: "#2B2129" }}>
                Idle State at Launcher and Welcome Sizes (md & lg)
              </h2>
            </div>
            <div style={{ fontSize: "12px", color: "#7E707A", fontFamily: "var(--pnova-font-mono)" }}>
              md = 46px (Launcher) · lg = 80px (Chat Header / Welcome)
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
            {/* md size */}
            <div style={{ background: "#FDFBF7", border: "1px solid #F0E6D8", borderRadius: "14px", padding: "24px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "12px" }}>
              <div style={{ filter: "drop-shadow(0 4px 12px rgba(177, 31, 75, 0.12))" }}>
                <RobotAvatar size="md" state="idle" />
              </div>
              <div style={{ textAlign: "center" }}>
                <span style={{ fontWeight: "700", fontSize: "14px", color: "#2B2129" }}>Size md (46 × 46px)</span>
                <p style={{ margin: "4px 0 0 0", fontSize: "12px", color: "#7E707A" }}>Used for floating launcher button & message avatars</p>
              </div>
            </div>

            {/* lg size */}
            <div style={{ background: "#FDFBF7", border: "1px solid #F0E6D8", borderRadius: "14px", padding: "24px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "12px" }}>
              <div style={{ filter: "drop-shadow(0 8px 20px rgba(177, 31, 75, 0.15))" }}>
                <RobotAvatar size="lg" state="idle" />
              </div>
              <div style={{ textAlign: "center" }}>
                <span style={{ fontWeight: "700", fontSize: "14px", color: "#2B2129" }}>Size lg (80 × 80px)</span>
                <p style={{ margin: "4px 0 0 0", fontSize: "12px", color: "#7E707A" }}>Used for chat panel welcome screen & showcase hero</p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. REVIEW ITEM 2: All Six Discrete States Side-by-Side */}
        <section id="review-all-states" style={{ background: "#FFFFFF", borderRadius: "20px", border: "1px solid #E5D7C5", padding: "28px", boxShadow: "0 4px 18px rgba(34, 27, 36, 0.05)" }}>
          <div style={{ marginBottom: "20px" }}>
            <span style={{ fontSize: "11px", fontWeight: "600", color: "#B11F4B", textTransform: "uppercase", letterSpacing: "0.06em", fontFamily: "var(--pnova-font-mono)" }}>Requirement 2</span>
            <h2 style={{ margin: "2px 0 4px 0", fontSize: "20px", fontWeight: "700", color: "#2B2129" }}>
              All Six Interactive States
            </h2>
            <p style={{ margin: 0, color: "#574B54", fontSize: "13px" }}>
              Expressive eye and antenna behaviors across full interaction cycle: idle blinking, attentive listening, thinking twinkle, responding pulse, success mint, and apologetic error amber.
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: "14px" }}>
            {allStates.map((st) => (
              <div
                key={st.id}
                style={{
                  background: "#FDFBF7",
                  border: "1px solid #F0E6D8",
                  borderRadius: "14px",
                  padding: "18px 12px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "10px",
                  textAlign: "center",
                }}
              >
                <RobotAvatar size="md" state={st.id} />
                <div>
                  <div style={{ fontWeight: "700", fontSize: "13px", color: "#2B2129" }}>
                    {st.label}
                  </div>
                  <p style={{ margin: "4px 0 0 0", fontSize: "11px", color: "#7E707A", lineHeight: "1.4" }}>
                    {st.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3. REVIEW ITEM 3: Close-Up Details */}
        <section id="review-details" style={{ background: "#FFFFFF", borderRadius: "20px", border: "1px solid #E5D7C5", padding: "28px", boxShadow: "0 4px 18px rgba(34, 27, 36, 0.05)" }}>
          <div style={{ marginBottom: "20px" }}>
            <span style={{ fontSize: "11px", fontWeight: "600", color: "#B11F4B", textTransform: "uppercase", letterSpacing: "0.06em", fontFamily: "var(--pnova-font-mono)" }}>Requirement 3</span>
            <h2 style={{ margin: "2px 0 4px 0", fontSize: "20px", fontWeight: "700", color: "#2B2129" }}>
              Close-Up Anatomical Detailing (Extra Large)
            </h2>
            <p style={{ margin: 0, color: "#574B54", fontSize: "13px" }}>
              Signature 5-petal flower antenna, warm ivory body shell, espresso curved visor, blush cheeks, and cheerful mouth line.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", background: "#FDFBF7", borderRadius: "14px", border: "1px solid #F0E6D8", padding: "36px" }}>
            <div style={{ filter: "drop-shadow(0 12px 28px rgba(177, 31, 75, 0.18))" }}>
              <RobotAvatar size="xl" state="idle" />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default RobotShowcase;
