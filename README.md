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

## Automated Testing & CI

PadhAI uses **Vitest** (`v5.1.2`), **`@vitest/coverage-v8`**, and **React Testing Library** with path alias resolution (`@/* -> ./src/*` configured in [`vitest.config.mts`](vitest.config.mts)) and zero reliance on live Gemini credentials or external network access.

### Testing Architecture

```text
├── .github/workflows/ci.yml               # GitHub Actions CI (lint, typecheck, test, coverage, build)
├── vitest.config.mts                      # Vitest + React + V8 coverage configuration
├── src/test/setup.ts                      # DOM matchers & jsdom test setup
└── tests/
    ├── backend/
    │   ├── policy-and-limits.test.ts      # Tutoring limits, guards, Zod schemas, env, run summary
    │   ├── gemini-provider.test.ts        # Mocked @google/genai client, retries, error classification
    │   ├── tutor-api.test.ts              # /api/tutor & /api/health integration tests
    │   └── multilingual.test.ts           # Prompt & policy checks (English, Hindi, Hinglish, Tamil, Bengali)
    ├── execution/
    │   └── binary-search-execution.test.ts # 5-language line maps, bounds, midpoints [4,6,5], tokenizer
    └── frontend/
        └── mindbridge-app.test.tsx        # React Testing Library UI, Execution Lab, Reflection & resets
```

### Tested Scenarios

- **Tutoring Policy & State Machine:** Turn 1 instant completion, incorrect -> correct recovery, partial reasoning progression, 3-turn auto-reveal, Turn 1 clarification capping session progression to Hint 1, spoiler suppression, explicit `Show Solution` turn consumption, post-completion `409` rejection, and `Start New Run` full reset.
- **Understanding Assessment:** `"Demonstrated Understanding"` (0 hints, unaffected by neutral clarification), `"Developing"` (with hints), and `"Getting Started"` (solution revealed), each with one targeted recommendation.
- **Security & Input Validation:** Empty submissions, off-topic/prompt-injection redirects, strict Zod schema rejection of manipulated client counters/oversized messages, API key scrubbing (`[REDACTED]`), and malformed Gemini JSON fallback responses.
- **Provider Reliability:** Missing configuration (`503`), rate limits/quotas (`429`), network timeouts/invalid key/model errors (`502`), transient retry behavior, and zero learner turns consumed on upstream errors.
- **Binary Search Execution Lab:** Initial bounds `(0, 8)`, midpoint sequence `[4, 6, 5]`, values `[23, 38, 31]`, eliminated index ranges, final index `5`, 3 inspections, consistent state and line mappings across C, C++, Java, Python, and JavaScript, and lossless syntax highlighting.
- **Frontend UI & Accessibility:** Landing-to-Challenge transition, clickable array tile exploration, loading/error alerts, `Ctrl+Enter` keyboard submission, Execution Lab playback (`Play`/`Pause`, `First`, `Previous`, `Next`, `Restart`, speed selector, timeline slider, `Copy Code`, language persistence), theme toggle `aria-pressed`, and Reflection reset.
- **Multilingual Integration (Mocked):** Verifies multilingual adaptation rules in `BINARY_SEARCH_SYSTEM_INSTRUCTION` and identical policy/turn/hint enforcement across mocked English, Hindi, Hinglish, Tamil, and Bengali sessions.

### Test Commands

```bash
npm test              # Execute all tests once (non-watch)
npm run test:coverage # Execute tests with V8 statement, branch, function, and line coverage
npm run test:watch    # Interactive Vitest watch mode
```

### Latest Verified Test & Coverage Results

- **Test Run:** **6 test files passed, 63 / 63 tests passed (0 failed, 0 skipped)**
- **Overall Coverage (`src/**/*.{ts,tsx}` excluding types/test setup):**
  - **Statements:** `89.17%` (`618 / 693`)
  - **Branches:** `82.21%` (`527 / 641`)
  - **Functions:** `84.31%` (`129 / 153`)
  - **Lines:** `89.59%` (`594 / 663`)
- **Key Module Coverage Highlights:**
  - `src/lib/backend/`: `97.93%` statements, `100%` functions, `97.88%` lines
  - `src/app/api/tutor/route.ts`: `97.77%` statements, `100%` functions, `97.77%` lines
  - `src/app/api/health/route.ts`: `100%` statements/branches/functions/lines
  - `src/lib/shared/`: `95.65%` statements, `100%` functions, `95.65%` lines
  - `src/lib/frontend/`: `95.34%` statements, `100%` functions, `97.5%` lines

### Continuous Integration

[`ci.yml`](.github/workflows/ci.yml) runs on every push to `main` and pull request, executing:

1. `npm ci`
2. `npm run lint`
3. `npm run typecheck`
4. `npm test`
5. `npm run test:coverage`
6. `npm run build`

All CI steps use placeholder environment variables (`GEMINI_API_KEY=your_gemini_api_key_here`) and mocked Gemini responses.

### Known Testing Limitations

- **Mocked LLM Responses:** `@google/genai` is mocked in automated backend and multilingual tests; these tests verify deterministic prompt construction, schema validation, and policy enforcement, **not** live Gemini semantic grading accuracy or natural-language fluency across Hindi/Hinglish/Tamil/Bengali.
- **jsdom Component Environment:** Frontend tests simulate DOM events (`fetch`, `localStorage`, clipboard, timers) in `jsdom` rather than running a real Chromium browser; CSS layout, scroll animations, and computed visual contrast are not verified by Vitest.
- **In-Memory Backend State:** Rate-limit and session stores tested here reflect single-process server memory rather than distributed multi-instance persistence.
- **Entry & UI Primitives:** Thin Next.js App Router entry wrappers (`layout.tsx`, `page.tsx`, `manifest.ts`, `workspace/page.tsx`) and unused UI primitive helpers (`Badge.tsx`, `Button.tsx`) have 0% Vitest coverage.

## Available Scripts

- `npm run dev` — Start the Next.js development server.
- `npm run build` — Create an optimized production build.
- `npm run start` — Start the production server after building.
- `npm run lint` — Run ESLint checks.
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`).
- `npm test` — Run all Vitest suites without watch mode.
- `npm run test:coverage` — Run Vitest with V8 coverage reports.
- `npm run test:watch` — Run Vitest in interactive watch mode.
