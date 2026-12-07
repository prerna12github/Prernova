# Prernova — My AI Digital Twin

Prernova is the personal AI digital twin of **Prerna Kumari Sharma**, built to represent her projects, technical skills, education, research work, and career interests through real-time conversational interaction.

---

## Introduction

Prernova is not a general-purpose chatbot. It is a scoped digital twin grounded in verified knowledge files ([knowledge/knowledge.md](knowledge/knowledge.md), [knowledge/style.md](knowledge/style.md), and [knowledge/faq.jsonl](knowledge/faq.jsonl)) so visitors, recruiters, engineers, and collaborators can explore Prerna's background accurately.

When a visitor asks about topics outside Prerna's professional, academic, or project scope, Prernova politely declines without inventing facts or triggering alerts. When a visitor expresses genuine professional contact intent (such as collaboration, hiring, internships, interviews, or project partnerships), Prernova forwards a notification to Prerna and flags the conversation for live human follow-up in the Admin Console.

---

## Live Demo

The frontend and backend are deployed separately:

- **Frontend (Vercel):** https://prernova.vercel.app
- **Backend API (FastAPI Cloud):** https://prernova.fastapicloud.dev

---

## Features

- **Real-Time Streaming Chat (SSE):** Streams responses token-by-token from the backend via Server-Sent Events (`status`, `tool_call`, `delta`, `instant`, `done`, `error`), with Markdown rendering (`marked`) and copyable code blocks.
- **Instant FAQ Shortcuts & Deep Linking:** Visitors can type `Q1`–`Q12` (or open `?q=N` / `#faq=N` URLs) to receive pre-verified FAQ answers immediately without an LLM round trip, alongside agent-invoked `faq_tool` lookups for natural-language FAQ queries.
- **Scoped Digital Twin Persona:** Enforces strict identity ("Prernova, Prerna's digital twin") and scope boundaries, returning a polite fallback message for unrelated general-knowledge or out-of-scope personal questions without fabricating details.
- **Safeguarded Pushover Notifications:** Sends real-time Pushover alerts via `push_tool` only on genuine professional contact intent (collaboration, hiring, internships, interviews, or professional inquiries), while blocking keyword-only triggers, hypotheticals, and same-turn or cross-turn duplicate alerts within a conversation.
- **Conversation Persistence:** Persists visitor conversations in Supabase PostgreSQL (`messages` table) and restores `conversation_id` across page refreshes and route navigation using `localStorage` (`prernova_conversation_id`) and cookies (controlled by the frontend **Keep chat** toggle).
- **3-Way Human-in-the-Loop Admin Console (`/admin`):** Password-authenticated admin dashboard with signed `itsdangerous` session cookies, inbox search, `All` / `Unread` / `Needs you` filters, conversation resolution, and live human-owner replies that appear in the visitor's active chat via polling.
- **Embeddable React Chat Widget:** Includes a standalone floating widget ([PrernovaWidget.tsx](frontend/src/widget/PrernovaWidget.tsx)) with an animated SVG robot companion ([RobotAvatar.tsx](frontend/src/widget/RobotAvatar.tsx)), launcher button, suggested prompts, and conversation restoration.
- **Abuse & Cost Protections:** Enforces a moving-window rate limit of 20 messages per minute per `conversation_id` (`limits`) and truncates incoming messages beyond 20,000 characters before persistence or LLM calls.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | TypeScript, React 19, Vite 6, `marked`, custom CSS design tokens |
| **Backend** | Python 3.12+, FastAPI, Uvicorn, Pydantic, `itsdangerous`, `limits` |
| **AI / Agent Layer** | OpenAI Agents SDK (`openai-agents`), `AsyncOpenAI` client, Groq API (`openai/gpt-oss-20b`) |
| **Database** | Supabase PostgreSQL (`supabase` Python client) |
| **Notifications** | Pushover HTTP API (`https://api.pushover.net/1/messages.json`) |
| **Deployment** | Vercel (Frontend), FastAPI Cloud (Backend), Docker (optional containerized build) |

---

## Architecture

Prernova separates its static/React frontend from the FastAPI backend. Visitor chat requests either resolve instantly from `knowledge/faq.jsonl` (`Q1`–`Q12`) or stream through the Groq-backed agent equipped with `faq_tool` and `push_tool`, while persisting all conversation turns in Supabase.

```mermaid
flowchart LR
    V[Visitor Browser / Widget] -->|HTTPS + Cookies| FE[Frontend on Vercel\nVite + TypeScript + React]
    FE -->|SSE & REST API| BE[FastAPI Backend\nFastAPI Cloud]
    BE -->|Q1-Q12 Instant Match| KB[Knowledge Base\nknowledge/]
    BE -->|Agent Streaming| LLM[OpenAI Agents SDK\nGroq: openai/gpt-oss-20b]
    LLM -->|faq_tool| KB
    LLM -->|push_tool - Contact Intent| PO[Pushover API]
    BE <-->|Read / Write Messages| DB[(Supabase PostgreSQL\nmessages table)]
    A[Owner Admin Console /admin] -->|Signed Cookie Auth| BE
```

### Request Flow

1. **Visitor → Frontend:** A visitor opens the main chat UI (`index.html`) or floating widget (`PrernovaWidget`), restoring an existing `conversation_id` from browser storage/cookies if **Keep chat** is enabled.
2. **Frontend → FastAPI Backend:** Submitting a message sends `POST /api/chat` with `credentials: "include"` and accepts an `event: stream` SSE response.
3. **Backend Routing & Safeguards:** FastAPI validates/mints a UUIDv4 `conversation_id`, checks the 20 req/min rate limit, clamps messages over 20,000 characters, and saves the visitor message to Supabase.
4. **Instant FAQ or LLM Agent:** Bare `Q1`–`Q12` shortcuts return immediately from `knowledge/faq.jsonl`. All other messages load prior thread history from Supabase and stream through the `Prernova` agent (`openai/gpt-oss-20b` via Groq).
5. **Tools & Persistence:** The agent may invoke `faq_tool` for FAQ topics or `push_tool` for genuine contact requests (with duplicate-alert suppression). The completed reply is stored in Supabase, and any live reply posted by Prerna from `/admin` is picked up by visitor polling.

---

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── agent.py          # Groq client, OpenAI Agents SDK runner, faq_tool, push_tool & deduplication
│   │   ├── config.py         # Environment loading, Settings dataclass, cookie & model defaults
│   │   ├── database.py       # Supabase client & message/conversation queries
│   │   ├── knowledge.py      # Loader & parser for knowledge.md, style.md, and faq.jsonl
│   │   ├── main.py           # FastAPI app, CORS, rate limiting, SSE chat, visitor & admin routes
│   │   └── prompts.py        # Digital twin system prompt, scope fallback, and history formatting
│   ├── tests/                # Pytest unit, API, prompt, config, database, and e2e tests
│   ├── pyproject.toml        # Python dependencies and pytest configuration
│   └── uv.lock               # Locked backend dependency graph
├── frontend/
│   ├── index.html            # Main visitor chat page
│   ├── admin.html            # Human-owner Admin Console page
│   ├── widget.html           # Standalone widget showcase entry
│   ├── widget-preview.html   # Portfolio widget preview page
│   ├── vercel.json           # Vercel SPA/route rewrites for /admin
│   ├── vite.config.ts        # Multi-page Vite build & local API proxy config
│   └── src/
│       ├── main.ts           # Visitor chat controller, SSE handling, persistence, polling & deep links
│       ├── admin.ts          # Admin authentication, inbox filters, live human replies & resolution
│       ├── api.ts            # Typed frontend API client (supports VITE_PRENOVA_API_URL)
│       ├── components/       # Visitor UI components (RobotAvatar.ts, AboutModal.ts)
│       ├── styles/           # Design tokens, layout, chat, robot, and admin stylesheets
│       └── widget/           # Embeddable React widget (PrernovaWidget, ChatPanel, RobotLauncher, api)
├── design-system/            # Design documentation, CSS tokens, mockups, and brand assets
├── knowledge/
│   ├── knowledge.md          # Prerna's background, education, projects, and skills
│   ├── style.md              # Voice, tone, scope, and guardrail instructions
│   ├── faq.jsonl             # Structured Q1–Q12 FAQ entries and routing queries
│   └── pic.jpg               # Owner reference image
├── scripts/                  # Local Docker helper scripts, Fly.io config, and WordPress embed snippet
├── test/
│   └── TEST_PLAN.md          # Verification plan and test scenarios
├── Dockerfile                # Multi-stage Node + Python/uv container build
├── .dockerignore             # Docker build context exclusions
├── .gitignore                # Git ignore rules
└── LICENSE                   # MIT License
```

---

## Local Development Setup

### Prerequisites

- **Python** `>= 3.12` and [`uv`](https://docs.astral.sh/uv/)
- **Node.js** `>= 20` and `npm`
- **Groq API Key** (`GROQ_API_KEY`)
- **Supabase Project** with a `public.messages` table configured

### 1. Database Schema (Supabase)

Create the `messages` table in your Supabase SQL Editor:

```sql
create table public.messages (
  id                bigint generated always as identity primary key,
  conversation_id   uuid not null,
  conversation_name text,
  role              text not null check (role in ('visitor', 'avatar', 'human')),
  content           text not null,
  tool_calls        jsonb,
  needs_attention   boolean not null default false,
  read              boolean not null default false,
  created_at        timestamptz not null default now()
);

create index messages_conversation_id_idx on public.messages (conversation_id);
create index messages_created_at_idx on public.messages (created_at desc);

grant select, insert, update, delete on public.messages to service_role;
```

### 2. Configure Environment Variables

Create a `.env` file in the repository root (see [Environment Variables](#environment-variables) below).

### 3. Run the Backend

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload --app-dir .
```

The backend runs at `http://127.0.0.1:8000` (health check at `GET /health`).

### 4. Run the Frontend

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

The Vite dev server runs at `http://localhost:5173`. As configured in [frontend/vite.config.ts](frontend/vite.config.ts), local requests to `/api`, `/health`, `/admin/login`, `/admin/logout`, and `/admin/me` are proxied automatically to `http://127.0.0.1:8000`.

### Optional: Run Full Stack via Docker

With Docker running and a populated root `.env` file, you can build and run the combined image defined in [Dockerfile](Dockerfile) using:

```bash
./scripts/start_mac.sh   # macOS / Linux (stops with ./scripts/stop_mac.sh)
```

---

## Environment Variables

Create a `.env` file in the project root with your own credentials (never commit `.env` to version control).

### Backend Variables ([backend/app/config.py](backend/app/config.py) & [backend/app/main.py](backend/app/main.py))

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `OWNER_NAME` | Yes | `Prerna Kumari Sharma` | Display name of the digital twin owner used in prompts and UI config. |
| `GROQ_API_KEY` | Yes | — | Groq API key used by `AsyncOpenAI` against `https://api.groq.com/openai/v1`. |
| `MODEL` | No | `openai/gpt-oss-20b` | Model identifier passed to the Groq OpenAI-compatible endpoint. |
| `SUPABASE_URL` | Yes | — | Base URL of your Supabase project (without trailing `/rest/v1/`). |
| `SUPABASE_KEY` | Yes | — | Supabase server-side secret key (`sb_secret_...`). Never expose to the browser. |
| `ADMIN_PASSWORD` | Recommended | `prernova_admin_dev` | Password required to sign in to `/admin`. Always set a strong password in production. |
| `SESSION_SECRET` | Recommended | Derived from `ADMIN_PASSWORD` | Secret key used by `itsdangerous` to sign admin session cookies. |
| `COOKIE_SECURE` | No | Auto-detected | Set `1`/`true` to force `Secure` + `SameSite=None` cookies; `0`/`false` for local HTTP. Auto-enables when `ENVIRONMENT`/`ENV`/`APP_ENV`/`FASTAPI_ENV` is `production`/`prod` or when `FASTAPI_CLOUD` / `FLY_APP_NAME` is set. |
| `CORS_ORIGINS` | No | `""` | Comma-separated list of extra allowed CORS origins in addition to built-in defaults (`https://prernova.vercel.app`, `https://www.prernabuilds.me`, `https://prernova.fastapicloud.dev`, and localhost ports). |
| `PUSHOVER_USER` | No | `""` | Pushover user key for contact notifications. If omitted, notifications are still logged in the admin inbox. |
| `PUSHOVER_TOKEN` | No | `""` | Pushover application API token for sending alerts. |

### Frontend Variables ([frontend/src/api.ts](frontend/src/api.ts) & [frontend/src/widget/PrernovaWidget.tsx](frontend/src/widget/PrernovaWidget.tsx))

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_PRENOVA_API_URL` | Production | `""` (same origin / Vite proxy) | Base URL of the deployed FastAPI backend (e.g. `https://prernova.fastapicloud.dev`). |

### Example Root `.env` Template

```env
OWNER_NAME=Prerna Kumari Sharma
GROQ_API_KEY=your-groq-api-key
MODEL=openai/gpt-oss-20b
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_KEY=sb_secret_your_supabase_secret_key
ADMIN_PASSWORD=your-strong-admin-password
SESSION_SECRET=your-random-session-secret
COOKIE_SECURE=0
PUSHOVER_USER=your-pushover-user-key
PUSHOVER_TOKEN=your-pushover-api-token
```

---

## Deployment

Prernova is deployed with a split architecture:

### Frontend on Vercel

- Root directory: `frontend/`
- Build command: `npm run build` (`tsc && vite build`), outputting to `frontend/dist`
- Routing: [frontend/vercel.json](frontend/vercel.json) rewrites `/admin` and `/admin/` to `/admin.html`
- Environment variable: Set `VITE_PRENOVA_API_URL` in Vercel to `https://prernova.fastapicloud.dev` so all visitor, widget, and admin requests target the FastAPI backend with `credentials: "include"`.

### Backend on FastAPI Cloud

- Serves the FastAPI API (`app.main:app`) from `backend/` alongside `knowledge/`.
- Cross-origin requests from `https://prernova.vercel.app` (and Vercel preview subdomains matching `^https://prernova(-[a-zA-Z0-9-]+)?\.vercel\.app$`) are explicitly allowed with `allow_credentials=True`.
- For HTTPS cross-origin requests, visitor and admin cookies are issued with `SameSite=None` and `Secure=True` (via `should_use_secure_cookie` and `COOKIE_SECURE=1` / production environment detection).

The repository also includes a multi-stage [Dockerfile](Dockerfile) and reference Fly.io deployment scripts under `scripts/` (`scripts/deploy.sh`, `scripts/fly.toml`) for single-container self-hosting.

---

## Testing

### Backend Tests

Run the unit, prompt, config, knowledge, and API test suite without making live LLM calls:

```bash
cd backend
MODEL=openai/gpt-oss-20b uv run pytest tests/ -m "not llm" -v
```

Run only the Supabase connectivity test (requires valid `SUPABASE_URL` and `SUPABASE_KEY` in `.env`):

```bash
cd backend
uv run pytest tests/test_supabase_connection.py -v
```

Run live LLM integration tests (uses Groq API tokens):

```bash
cd backend
uv run pytest tests/ -m llm -v
```

### Frontend Build & Type Check

```bash
cd frontend
npm run build
```

This runs TypeScript type checking (`tsc`) followed by the Vite production bundle (`vite build`). Additional manual test cases are documented in [test/TEST_PLAN.md](test/TEST_PLAN.md).

---

## License

This project is licensed under the MIT License — see [LICENSE](LICENSE) for details.

- Copyright (c) 2026 Prerna Kumari Sharma
- Copyright (c) 2026 Ed Donner (for portions derived from `ed-donner/avatar`)

---

## Acknowledgements

Portions of the initial project structure, database schema pattern, and baseline design system were adapted from Ed Donner's [`ed-donner/avatar`](https://github.com/ed-donner/avatar) starter project, and extended into **Prernova** with Groq integration (`openai/gpt-oss-20b`), custom digital-twin scoping and notification safeguards, cross-origin persistence and admin session support, an embeddable React widget, and Prerna's personal knowledge base.
