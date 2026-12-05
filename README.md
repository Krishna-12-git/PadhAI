# PadhAI

> *Learn differently. Think independently.*

PadhAI is an adaptive AI tutor that guides your thinking, speaks your language, and turns complex concepts into meaningful understanding. Built with Next.js App Router, React 19, TypeScript, Tailwind CSS v4, and the Google Gemini API.

## Key Features

- **Five-Stage Guided Learning Flow:**
  1. **Landing** — Editorial introduction with light/dark theme support.
  2. **Challenge** — Focused Binary Search trace on `[3, 8, 12, 17, 23, 31, 38, 42, 56]` (target `31`) with exploratory number tiles.
  3. **AI Guidance (Adaptive Multilingual Learning Buddy)** — Gemini-powered evaluation (`@google/genai` + Zod) with a supportive college-senior persona that automatically detects and responds in the student's natural language, script, or mix (such as English, Hindi, Hinglish, Tamil, Spanish, and other Gemini-supported languages) without needing a language selector, retains established conversation language for code-only or empty follow-ups, and enforces server-side limits (max 3 learner turns, 2 progressive hints, 1 neutral clarification).
  4. **Multi-Language Interactive Execution Lab** — Deterministic Python-Tutor-style step-by-step execution unlocked after completion across **5 programming languages**:
     - **C** (`binary_search.c`)
     - **C++** (`binary_search.cpp`)
     - **Java** (`BinarySearch.java`)
     - **Python** (`binary_search.py`)
     - **JavaScript** (`binarySearch.js`)
     Includes syntax highlighting, language-specific line mapping, shared execution state when switching languages, `First`, `Previous`, `Play`/`Pause`, `Next`, `Restart`, `0.5x–2x` speed control, timeline scrubber, live variable tracker, animated array pointers, `Copy Code`, and local language preference persistence.
  5. **Reflection** — Evidence-based assessment (`Demonstrated Understanding`, `Developing`, `Getting Started`), strengths, improvement gaps, next learning step, and `Start New Run` reset.

## Tech Stack

- **Framework:** Next.js 16 (App Router)
- **Language:** TypeScript
- **UI & Styling:** React 19, Tailwind CSS v4 (Light `#F8F7F2` & Dark `#17161D` themes)
- **Backend:** Next.js API Route Handlers (`src/app/api/*`)
- **AI & Validation:** `@google/genai`, Zod

## Project Structure

```text
├── .env.example                           # Environment variable placeholders
├── .gitignore                             # Excludes .env files, node_modules, and build outputs
├── next.config.ts                         # Next.js configuration
├── postcss.config.mjs                     # Tailwind CSS PostCSS configuration
├── tsconfig.json                          # TypeScript configuration
└── src/
    ├── app/
    │   ├── api/
    │   │   ├── health/route.ts            # GET /api/health (backend & Gemini readiness)
    │   │   └── tutor/route.ts             # POST /api/tutor (server-enforced tutoring API)
    │   ├── workspace/page.tsx             # Redirects to /
    │   ├── globals.css                    # Light/dark editorial theme tokens & animations
    │   ├── icon.svg                       # PadhAI open-book + AI sparkle favicon
    │   ├── layout.tsx                     # Root HTML layout & metadata
    │   ├── manifest.ts                    # Web app manifest for PadhAI
    │   └── page.tsx                       # Main 5-stage application entry
    ├── components/
    │   ├── brand/                         # PadhAILogo & PadhAILogoIcon components
    │   ├── landing/                       # LandingStage & LandingHeroIllustration
    │   ├── layout/                        # AppHeader, AppFooter & ThemeToggle
    │   ├── learning/                      # ChallengeStage, ExecutionLabStage, InteractiveArrayTiles, MindBridgeApp, ReflectionStage
    │   └── ui/                            # Base UI primitives
    ├── lib/
    │   ├── backend/                       # Server-only Gemini client, limits, policy, schemas
    │   ├── frontend/                      # API client & run summary generator
    │   └── shared/                        # Constants, 5-language execution frames & syntax tokenizer
    └── types/                             # Shared TypeScript interfaces & API contracts
```

## Setup & Local Development

1. **Install dependencies** (requires Node.js 22+):

   ```bash
   npm install
   ```

2. **Configure environment variables:**

   ```bash
   cp .env.example .env
   ```

   Variables in `.env`:
   - `GEMINI_API_KEY` — Your Google Gemini API key (kept strictly server-side).
   - `GEMINI_MODEL` — Target Gemini model (defaults to `gemini-3.5-flash-lite`).
   - `NEXT_PUBLIC_APP_NAME` — Optional display name (defaults to `PadhAI`).

3. **Run the development server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

## Backend API Endpoints

- `GET /api/health` — Returns backend readiness and Gemini configuration status (never exposes `GEMINI_API_KEY`).
- `POST /api/tutor` — Evaluates Binary Search reasoning for `[3, 8, 12, 17, 23, 31, 38, 42, 56]` (target `31`) with server-enforced turn, hint, clarification, and completion rules.

### `POST /api/tutor` Request

```json
{
  "action": "submit",
  "message": "string",
  "session_id": "optional-session-id",
  "history": [{ "role": "student", "content": "..." }]
}
```

### `POST /api/tutor` Response

```json
{
  "status": "correct | incorrect | partial | off_topic | needs_clarification",
  "feedback": "string",
  "misconception": "string | null",
  "hint": "string | null",
  "hint_number": 0,
  "should_reveal_solution": false
}
```

## Available Scripts

- `npm run dev` — Start the Next.js development server.
- `npm run build` — Create an optimized production build.
- `npm run start` — Start the production server after building.
- `npm run lint` — Run ESLint checks.
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`).
