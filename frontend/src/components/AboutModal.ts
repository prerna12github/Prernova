/**
 * About Prernova Modal Component
 * Displays verified details on Prerna Kumari Sharma, Prernova's architecture,
 * technical projects, and links to her portfolio and profiles.
 */

export function setupAboutModal(): { open: () => void; close: () => void } {
  let modalOverlay = document.getElementById('aboutModalOverlay');

  if (!modalOverlay) {
    modalOverlay = document.createElement('div');
    modalOverlay.id = 'aboutModalOverlay';
    modalOverlay.className = 'modal-backdrop';
    modalOverlay.setAttribute('role', 'dialog');
    modalOverlay.setAttribute('aria-modal', 'true');
    modalOverlay.setAttribute('aria-labelledby', 'aboutModalTitle');

    modalOverlay.innerHTML = `
      <div class="modal-card">
        <header class="modal-header">
          <div class="modal-title-group">
            <span class="system-status">
              <span class="status-dot"></span>
              <span>SYSTEM SPEC</span>
            </span>
            <h2 id="aboutModalTitle" class="modal-title">About Prernova</h2>
            <p class="modal-subtitle">Personal AI Digital Twin · Prerna Kumari Sharma</p>
          </div>
          <button class="modal-close-btn" id="aboutModalCloseBtn" aria-label="Close modal">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </header>

        <div class="modal-body">
          <section class="modal-section">
            <h3 class="modal-section-title">The Digital Twin Concept</h3>
            <p>
              <strong>Prernova</strong> is an interactive personal AI digital twin engineered to represent 
              <strong>Prerna Kumari Sharma</strong>. It enables recruiters, engineers, and collaborators to explore 
              her academic credentials, software engineering projects, and research in agentic AI.
            </p>
            <p class="text-subtle">
              Prernova answers transparently using strict verified knowledge files. When encountering questions outside 
              its scope or requiring personal coordination, it notifies Prerna directly so she can step in.
            </p>
          </section>

          <section class="modal-section">
            <h3 class="modal-section-title">About Prerna</h3>
            <div class="modal-grid-stats">
              <div class="stat-pill">
                <span class="stat-label">Education</span>
                <span class="stat-val">MCA, KGEC (2025–Present)</span>
              </div>
              <div class="stat-pill">
                <span class="stat-label">Undergraduate</span>
                <span class="stat-val">B.Sc. (Hons) CS, Kalyani Univ (2022–2025)</span>
              </div>
              <div class="stat-pill">
                <span class="stat-label">Entrance Merit</span>
                <span class="stat-val">WBJECA 2025 Rank 62</span>
              </div>
              <div class="stat-pill">
                <span class="stat-label">Core Focus</span>
                <span class="stat-val">Agentic AI, LLMs, Distributed Systems</span>
              </div>
            </div>
          </section>

          <section class="modal-section">
            <h3 class="modal-section-title">Featured Engineering Projects</h3>
            <div class="modal-project-list">
              <div class="project-item">
                <div class="project-head">
                  <strong>Agentic Literature Review Assistant</strong>
                  <span class="badge badge--cyan">LangGraph · Gemini</span>
                </div>
                <p>Multi-agent workflow with human-in-the-loop checkpoints, MiniLM embedding clusters, and citation provenance.</p>
              </div>

              <div class="project-item">
                <div class="project-head">
                  <strong>Accident Detection CNN</strong>
                  <span class="badge badge--mint">MobileNetV2 · OpenCV</span>
                </div>
                <p>Real-time CCTV accident detection running quantized models on resource-constrained hardware.</p>
              </div>

              <div class="project-item">
                <div class="project-head">
                  <strong>U-Short URL Platform</strong>
                  <span class="badge">FastAPI · Valkey · Postgres</span>
                </div>
                <p>High-throughput URL shortener with Valkey caching and automated pg_cron 30-day lifecycle expiration.</p>
              </div>
            </div>
          </section>

          <section class="modal-section">
            <h3 class="modal-section-title">Architecture & Telemetry</h3>
            <p class="text-subtle">
              Backend is built with <strong>FastAPI</strong>, <strong>Google Gemini (gemini-3.1-flash-lite)</strong> via the 
              OpenAI Agents SDK, and persistent multi-turn storage in <strong>Supabase PostgreSQL</strong>.
              The interface follows a custom <em>Friendly Futuristic Robotics</em> design language.
            </p>
          </section>
        </div>

        <footer class="modal-footer">
          <div class="modal-links">
            <a href="https://www.prernabuilds.me" target="_blank" rel="noopener noreferrer" class="btn btn--primary btn--sm">
              <span>Visit Prerna's Portfolio</span>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                <polyline points="15 3 21 3 21 9"></polyline>
                <line x1="10" y1="14" x2="21" y2="3"></line>
              </svg>
            </a>
            <a href="https://github.com/prerna12github" target="_blank" rel="noopener noreferrer" class="btn btn--secondary btn--sm">
              <span>GitHub</span>
            </a>
            <a href="https://linkedin.com/in/prerna-kumari-sharma" target="_blank" rel="noopener noreferrer" class="btn btn--secondary btn--sm">
              <span>LinkedIn</span>
            </a>
          </div>
        </footer>
      </div>
    `;

    document.body.appendChild(modalOverlay);

    // Event listeners
    const closeBtn = modalOverlay.querySelector('#aboutModalCloseBtn') as HTMLButtonElement;
    closeBtn?.addEventListener('click', close);

    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) {
        close();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalOverlay?.classList.contains('is-open')) {
        close();
      }
    });
  }

  function open(): void {
    modalOverlay?.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }

  function close(): void {
    modalOverlay?.classList.remove('is-open');
    document.body.style.overflow = '';
  }

  return { open, close };
}
