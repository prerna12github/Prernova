export type RobotState = 'idle' | 'listening' | 'thinking' | 'responding' | 'success' | 'error';
export type RobotSize = 'sm' | 'md' | 'lg';

/**
 * Creates an interactive SVG-based Prernova Robot Avatar element.
 * Follows the friendly futuristic robotics aesthetic:
 * Smooth ceramic white outer shell, metallic silver accents, dark visor, and expressive cyan LED eyes.
 */
export function createRobotAvatar(size: RobotSize = 'md', initialState: RobotState = 'idle'): HTMLElement {
  const container = document.createElement('div');
  container.className = `prernova-robot prernova-robot--${size}`;
  container.setAttribute('data-state', initialState);
  container.setAttribute('role', 'img');
  container.setAttribute('aria-label', `Prernova Robot Avatar (${initialState})`);

  container.innerHTML = `
    <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <!-- Ceramic Outer Shell Gradient -->
        <linearGradient id="prernovaCeramicGrad" x1="50" y1="6" x2="50" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFFFFF" />
          <stop offset="70%" stop-color="var(--robot-shell-white, #FFFFFF)" />
          <stop offset="100%" stop-color="var(--robot-shell-shade, #E2EAF1)" />
        </linearGradient>

        <!-- Metallic Side Panel Gradient -->
        <linearGradient id="prernovaMetalGrad" x1="0" y1="0" x2="100" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="var(--c-robot-silver, #E3EAF0)" />
          <stop offset="50%" stop-color="var(--robot-panel-metal, #CBD7E2)" />
          <stop offset="100%" stop-color="var(--c-metal-grey, #CAD5DF)" />
        </linearGradient>

        <!-- Visor Gradient -->
        <linearGradient id="prernovaVisorGrad" x1="50" y1="32" x2="50" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#141C24" />
          <stop offset="100%" stop-color="var(--robot-visor, #1E2D3B)" />
        </linearGradient>
      </defs>

      <!-- Top Sensory Node -->
      <rect x="47" y="4" width="6" height="5" rx="2.5" fill="var(--robot-panel-metal, #CBD7E2)" />
      <circle cx="50" cy="5" r="1.5" fill="var(--c-electric-cyan, #36C8E5)" />

      <!-- Left Ear Panel / Audio Node -->
      <rect x="13" y="37" width="9" height="26" rx="4.5" fill="url(#prernovaMetalGrad)" class="robot-side-panel" stroke="var(--border-subtle, #D5DFE8)" stroke-width="1" />
      <line x1="17" y1="44" x2="17" y2="56" stroke="var(--c-graphite, #263544)" stroke-width="1.2" stroke-linecap="round" opacity="0.6" />

      <!-- Right Ear Panel / Audio Node -->
      <rect x="78" y="37" width="9" height="26" rx="4.5" fill="url(#prernovaMetalGrad)" class="robot-side-panel" stroke="var(--border-subtle, #D5DFE8)" stroke-width="1" />
      <line x1="83" y1="44" x2="83" y2="56" stroke="var(--c-graphite, #263544)" stroke-width="1.2" stroke-linecap="round" opacity="0.6" />

      <!-- Main Ceramic Head Shell -->
      <path
        d="M 23 30 C 23 15, 36 7, 50 7 C 64 7, 77 15, 77 30 L 77 62 C 77 77, 65 89, 50 89 C 35 89, 23 77, 23 62 Z"
        fill="url(#prernovaCeramicGrad)"
        stroke="var(--border-subtle, #D5DFE8)"
        stroke-width="1.5"
        class="robot-shell"
      />

      <!-- Subtle Forehead Seam -->
      <path d="M 36 21 Q 50 24 64 21" stroke="var(--border-subtle, #D5DFE8)" stroke-width="1" stroke-linecap="round" opacity="0.7" />

      <!-- Dark Visor Display Area -->
      <rect
        x="28"
        y="33"
        width="44"
        height="28"
        rx="11"
        fill="url(#prernovaVisorGrad)"
        stroke="rgba(255, 255, 255, 0.08)"
        stroke-width="1"
        class="robot-visor"
      />

      <!-- Expressive Cyan LED Eyes -->
      <g class="robot-eyes-group">
        <!-- Left Eye -->
        <ellipse
          cx="40.5"
          cy="46.5"
          rx="4.8"
          ry="5.8"
          class="robot-eye robot-eye-left"
        />
        <!-- Left Eye Highlight Dot -->
        <circle cx="42" cy="44.5" r="1.2" fill="#FFFFFF" opacity="0.8" pointer-events="none" />

        <!-- Right Eye -->
        <ellipse
          cx="59.5"
          cy="46.5"
          rx="4.8"
          ry="5.8"
          class="robot-eye robot-eye-right"
        />
        <!-- Right Eye Highlight Dot -->
        <circle cx="61" cy="44.5" r="1.2" fill="#FFFFFF" opacity="0.8" pointer-events="none" />
      </g>

      <!-- Friendly Lower Chin Seam / Mic Port -->
      <path d="M 43 72 Q 50 75 57 72" stroke="var(--robot-panel-metal, #CBD7E2)" stroke-width="1.2" stroke-linecap="round" opacity="0.8" class="robot-seam" />
      <rect x="47" y="78" width="6" height="2" rx="1" fill="var(--robot-panel-metal, #CBD7E2)" opacity="0.6" />
    </svg>
  `;

  return container;
}

/**
 * Updates the state of an existing robot avatar element.
 */
export function setRobotState(element: HTMLElement, state: RobotState): void {
  element.setAttribute('data-state', state);
  element.setAttribute('aria-label', `Prernova Robot Avatar (${state})`);
}
