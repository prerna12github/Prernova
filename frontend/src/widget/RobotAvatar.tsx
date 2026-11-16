import React from "react";

export type RobotState =
  | "idle"
  | "listening"
  | "thinking"
  | "responding"
  | "success"
  | "error";

export type RobotSize = "sm" | "md" | "lg" | "xl";

export interface RobotAvatarProps {
  size?: RobotSize;
  state?: RobotState;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}

/**
 * Prernova Companion Avatar
 * Warm ivory ceramic shell, soft blush cheeks, burgundy accents,
 * and a playful 5-petal flower antenna reflecting Prerna's portfolio spirit.
 */
export const RobotAvatar: React.FC<RobotAvatarProps> = ({
  size = "md",
  state = "idle",
  className = "",
  style,
  title,
}) => {
  const accessibleLabel = title || `Prernova Companion Avatar (${state})`;

  return (
    <div
      className={`pnova-robot pnova-robot--${size} ${className}`}
      data-state={state}
      role="img"
      aria-label={accessibleLabel}
      style={style}
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          {/* Warm Ivory / Cream Body Gradient */}
          <linearGradient
            id="pnovaWarmBodyGrad"
            x1="50"
            y1="16"
            x2="50"
            y2="92"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="45%" stopColor="#FDFBF7" />
            <stop offset="100%" stopColor="#F5EFE6" />
          </linearGradient>

          {/* Soft Muted Peach / Warm Ear Node Gradient */}
          <linearGradient
            id="pnovaEarGrad"
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" stopColor="#F7ECE1" />
            <stop offset="100%" stopColor="#ECDCCB" />
          </linearGradient>

          {/* Deep Warm Espresso Visor Gradient */}
          <linearGradient
            id="pnovaWarmVisorGrad"
            x1="50"
            y1="34"
            x2="50"
            y2="66"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#221B24" />
            <stop offset="100%" stopColor="#2E232F" />
          </linearGradient>

          {/* Flower Center Radial Gradient */}
          <radialGradient
            id="pnovaFlowerCenterGrad"
            cx="50%"
            cy="50%"
            r="50%"
          >
            <stop offset="0%" stopColor="#FFE082" />
            <stop offset="100%" stopColor="#FFA000" />
          </radialGradient>

          {/* Soft Blush Shadow Filter */}
          <filter id="pnovaBlushGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="1.5" result="blur" />
          </filter>
        </defs>

        {/* 1. Flower Antenna Stem */}
        <path
          d="M 50 20 Q 50 12, 50 8"
          stroke="#4A3B4E"
          strokeWidth="2.4"
          strokeLinecap="round"
          className="robot-antenna-stem"
        />

        {/* 2. Antenna Signature 5-Petal Flower */}
        <g className="robot-antenna-flower" transform="translate(50, 7)">
          {/* Petals (Burgundy/Berry pink) */}
          <circle cx="0" cy="-4.2" r="2.8" fill="#B11F4B" opacity="0.95" />
          <circle cx="4" cy="-1.3" r="2.8" fill="#B11F4B" opacity="0.95" />
          <circle cx="2.5" cy="3.4" r="2.8" fill="#B11F4B" opacity="0.95" />
          <circle cx="-2.5" cy="3.4" r="2.8" fill="#B11F4B" opacity="0.95" />
          <circle cx="-4" cy="-1.3" r="2.8" fill="#B11F4B" opacity="0.95" />
          {/* Golden Center Core */}
          <circle cx="0" cy="0" r="2.2" fill="url(#pnovaFlowerCenterGrad)" />
        </g>

        {/* 3. Left Audio Pod / Ear */}
        <rect
          x="12"
          y="38"
          width="8.5"
          height="22"
          rx="4.25"
          fill="url(#pnovaEarGrad)"
          stroke="#DECBB9"
          strokeWidth="1.2"
          className="robot-ear"
        />
        <circle cx="16.25" cy="49" r="2.2" fill="#E892A2" opacity="0.75" />

        {/* 4. Right Audio Pod / Ear */}
        <rect
          x="79.5"
          y="38"
          width="8.5"
          height="22"
          rx="4.25"
          fill="url(#pnovaEarGrad)"
          stroke="#DECBB9"
          strokeWidth="1.2"
          className="robot-ear"
        />
        <circle cx="83.75" cy="49" r="2.2" fill="#E892A2" opacity="0.75" />

        {/* 5. Main Rounded Organic Head Body */}
        <rect
          x="18"
          y="18"
          width="64"
          height="66"
          rx="27"
          fill="url(#pnovaWarmBodyGrad)"
          stroke="#DECBB9"
          strokeWidth="1.5"
          className="robot-body-shell"
        />

        {/* 6. Soft Forehead Accent Arc */}
        <path
          d="M 37 25 Q 50 28 63 25"
          stroke="#ECDCCB"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* 7. Warm Espresso Curved Visor */}
        <rect
          x="25.5"
          y="33"
          width="49"
          height="32"
          rx="14"
          fill="url(#pnovaWarmVisorGrad)"
          stroke="#3D2F40"
          strokeWidth="1"
          className="robot-visor"
        />

        {/* 8. Expressive LED Eyes & States */}
        <g className="robot-eyes-group">
          {/* Left Eye */}
          <ellipse
            cx="39.5"
            cy="47.5"
            rx="5.2"
            ry="6.5"
            className="robot-eye robot-eye-left"
          />
          {/* Eye Sparkle / Highlight */}
          <circle
            cx="41.2"
            cy="45.2"
            r="1.6"
            fill="#FFFFFF"
            className="robot-eye-sparkle"
          />

          {/* Right Eye */}
          <ellipse
            cx="60.5"
            cy="47.5"
            rx="5.2"
            ry="6.5"
            className="robot-eye robot-eye-right"
          />
          {/* Eye Sparkle / Highlight */}
          <circle
            cx="62.2"
            cy="45.2"
            r="1.6"
            fill="#FFFFFF"
            className="robot-eye-sparkle"
          />
        </g>

        {/* 9. Adorable Blush Cheeks */}
        <ellipse
          cx="31"
          cy="57.5"
          rx="4.5"
          ry="2.8"
          fill="#F28B9F"
          opacity="0.85"
          className="robot-blush robot-blush-left"
          filter="url(#pnovaBlushGlow)"
        />
        <ellipse
          cx="69"
          cy="57.5"
          rx="4.5"
          ry="2.8"
          fill="#F28B9F"
          opacity="0.85"
          className="robot-blush robot-blush-right"
          filter="url(#pnovaBlushGlow)"
        />

        {/* 10. Little Cheerful Mouth Line */}
        <path
          d="M 46 56 Q 50 58.5 54 56"
          stroke="#F8CAD2"
          strokeWidth="1.5"
          strokeLinecap="round"
          className="robot-mouth"
        />

        {/* 11. Subtle Chin Detail / Mic Dot */}
        <circle
          cx="50"
          cy="77"
          r="1.5"
          fill="#DECBB9"
          opacity="0.8"
        />
      </svg>
    </div>
  );
};

export default RobotAvatar;
