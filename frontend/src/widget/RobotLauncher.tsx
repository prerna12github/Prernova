import React from "react";
import { RobotAvatar, RobotState } from "./RobotAvatar";

export interface RobotLauncherProps {
  isOpen: boolean;
  onToggle: () => void;
  robotState?: RobotState;
}

export const RobotLauncher: React.FC<RobotLauncherProps> = ({
  isOpen,
  onToggle,
  robotState = "idle",
}) => {
  return (
    <button
      type="button"
      className={`pnova-launcher-btn ${isOpen ? "is-active" : ""}`}
      onClick={onToggle}
      aria-label={isOpen ? "Close Prernova chat" : "Meet Prernova — Prerna's AI digital twin"}
      aria-expanded={isOpen}
      aria-haspopup="dialog"
      title={isOpen ? "Close Prernova" : "Meet Prernova"}
    >
      {/* Online indicator badge */}
      <span className="pnova-status-badge" aria-hidden="true" />

      {/* Robot Avatar inside the floating pod */}
      <RobotAvatar size="md" state={isOpen ? "listening" : robotState} />

      {/* Hover tooltip */}
      <span className="pnova-launcher-tooltip" aria-hidden="true">
        {isOpen ? "Close chat" : "Meet Prernova · AI Twin"}
      </span>
    </button>
  );
};

export default RobotLauncher;
