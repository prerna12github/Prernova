# Prernova Test Plan & Verification Matrix

This document tracks verification for **Prernova — Personal AI Digital Twin** representing Prerna Kumari Sharma.

---

## 1. Backend Verification

- [x] **Configuration Loading (`backend/tests/test_config.py`)**
  - [x] Loads `OWNER_NAME` ("Prerna Kumari Sharma").
  - [x] Sets model default (`gemini-3.1-flash-lite`).
  - [x] Sets Google Gemini OpenAI-compatible base URL.
  - [x] Derives signed session secret fallback if unset.
  - [x] Parses `COOKIE_SECURE` boolean flag.

- [x] **Knowledge Loading & Instant FAQs (`backend/tests/test_knowledge.py`)**
  - [x] Loads `knowledge.md` profile with authentic projects and education.
  - [x] Loads `style.md` persona instructions.
  - [x] Parses all 12 entries from `faq.jsonl`.
  - [x] Regex matching for instant shortcuts (`^q\d{1,2}$`).
  - [x] Instant answer formatting restating question before answer.
  - [x] `format_faq_tool_result` output.

- [x] **Prompt Assembly & Multi-Turn Context (`backend/tests/test_prompts.py`)**
  - [x] Dynamic FAQ routing table included in system prompt.
  - [x] Rules against hallucination, pretending to be human, and secret leakage.
  - [x] 3-way conversation history builder (`[Visitor]`, `[Prernova]`, `[Prerna Kumari Sharma (Human Owner)]`).

- [x] **Agent Tools & Execution (`backend/tests/test_agent_unit.py`)**
  - [x] `faq_tool` looks up FAQ by number and formats markdown response.
  - [x] `push_tool` sets `needs_attention = True` and handles Pushover dispatch safely.
  - [x] OpenAI Agents SDK + Gemini model integration verified.

- [x] **Database & Conversation Lifecycle (`backend/tests/test_database_unit.py`)**
  - [x] Supabase connection and Data API connectivity verified.
  - [x] Saving visitor, avatar, and human messages.
  - [x] Admin inbox conversation aggregation and sorting by recent activity.
  - [x] Single round-trip open conversation marking read and clearing attention.
  - [x] Updating visitor name on conversation.
  - [x] Marking conversations resolved.

- [x] **FastAPI Endpoints & Abuse Protection (`backend/tests/test_api_endpoints.py`)**
  - [x] `GET /health` returns status ok.
  - [x] `GET /api/config` returns public owner name and model.
  - [x] `POST /api/conversations/reset` mints unguessable UUID and sets cookie.
  - [x] `GET /api/conversations/{id}` retrieves thread and derives conversation name.
  - [x] `POST /api/chat` with `Q3` returns instant answer without calling Gemini.
  - [x] `POST /api/chat` clamping visitor messages exceeding 20,000 characters.
  - [x] Per-conversation rate limiting (20 messages/min returning HTTP 429).
  - [x] Admin authentication (`/admin/login`, signed session cookies, `/admin/logout`, `/admin/me`).
  - [x] Admin protected APIs (401 without cookie, 200 with cookie).
  - [x] Admin human replies (`role='human'`).

---

## 2. Frontend Build & Static Serving

- [x] **Vite & TypeScript Compilation**
  - [x] `npm run build` succeeds with zero TypeScript errors.
  - [x] Multi-page build producing `dist/index.html` and `dist/admin.html`.
  - [x] Chunking and bundling assets into `dist/assets/`.

- [x] **Design Tokens & Assets**
  - [x] Brand palette (Accent Yellow `#ecad0a`, Blue Primary `#209dd7`, Purple Secondary `#753991`, Dark Navy `#032147`).
  - [x] Google Fonts (`Newsreader`, `Hanken Grotesk`, `JetBrains Mono`).
  - [x] SVG icon sprite (`icons.svg`).
  - [x] Custom generated avatar assets for Prerna & Prernova (`avatar-human.png`, `avatar-robot.png`, `avatar-robot-round.png`).
  - [x] Dark and light theme toggle with persistent preference.

- [x] **Visitor Interface Features**
  - [x] Responsive layout with topbar and brand headers.
  - [x] Visitor name field and "Keep chat" cookie toggle.
  - [x] Starter suggestion chips with instant submission.
  - [x] Docked composer with autofocus on load and refocus after send.
  - [x] Live tool-status indicators (`Calling faq_tool...` -> `faq_tool · done`).
  - [x] Instant FAQ tag (`.instant-tag`).
  - [x] Deep link handling (`?q=N` auto-submits and clears URL parameter).
  - [x] Polling cadence (10s active, easing to 60s idle) for human responses.

- [x] **Admin Dashboard Features**
  - [x] Password login gate with error handling.
  - [x] Inbox sidebar with unread dots, needs-attention badges, and message previews.
  - [x] Search filter and filter chips (All, Unread, Needs you).
  - [x] Thread view with header, visitor details, and resolved button.
  - [x] Human composer with photo banner ("Posting as Prerna Kumari Sharma (live)").
  - [x] Keyboard navigation (`↑`/`↓` to switch conversations, `Enter` to send).
  - [x] Responsive mobile layout (master/detail with back button).

- [x] **FastAPI Static Mount**
  - [x] `GET /` serves `dist/index.html`.
  - [x] `GET /admin` serves `dist/admin.html`.
  - [x] `GET /assets/*` serves static CSS, JS, and image assets.
  - [x] `GET /icons.svg` serves SVG icon sprite.

---

## 3. End-to-End Multi-Party Verification

- [x] **End-to-End Flow Test (`backend/tests/test_e2e_flow.py`)**
  - [x] Visitor A connects, receives unique conversation ID.
  - [x] Visitor A sends questions and receives streamed response.
  - [x] Visitor B connects with independent conversation ID (perfect isolation).
  - [x] Admin views both conversations in dashboard inbox.
  - [x] Admin replies to Visitor A.
  - [x] Visitor A receives human message on next poll.
  - [x] Visitor B's thread remains untouched.
