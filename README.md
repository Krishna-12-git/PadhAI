# PadhAI

[Development roadmap](ROADMAP.md)


> *Learn differently. Think independently.*

PadhAI is an adaptive AI tutor that guides your thinking, speaks your language, and turns complex concepts into meaningful understanding. Built with Next.js App Router, React 19, TypeScript, Tailwind CSS v4, and the Google Gemini API.

## Public release and local AI

The default public experience includes authored **Stacks** and **Linear Search**
lessons, interactive diagrams, a deterministic search walkthrough, answer-key
practice, a five-language draft editor, the scripted Binary Search Lab, and
optional local-voice playback. Browser-local learning memory is opt-in. It can
record practice results and resume supported curated lessons without sending
them to a provider. Clearing memory is separate from navigating away. The public
editor drafts code without running it or sending it to the tutor.

| Runtime | Remote tutor |
| --- | --- |
| Production or preview | Disabled in both tutor routes and the provider wrapper, even if an AI mode or key is present |
| Local Next.js development with missing or invalid settings | Disabled |
| Local Next.js development with explicit `PADHAI_DEPLOYMENT_MODE=local-ai` and a configured key | Available for eligible private testing |
| Restricted AI pilot | Reserved for a later release |

For local AI, set the server-only `PADHAI_DEPLOYMENT_MODE=local-ai` and
`GEMINI_API_KEY` in your ignored local environment file, then run
`npm run dev -- --hostname 127.0.0.1`. Keep that server on loopback. Do not
expose it through a tunnel or public bind. The app rejects AI mode when Vercel
environment markers are present and in all production builds. The Vitest
environment opts into mocked local mode explicitly. A local `next start`
still runs the public deterministic release. Browser requests cannot select a
deployment mode. Set no Gemini key in Vercel Production or Preview.

The legacy tutor endpoint remains local-only for compatibility with its test
and legacy UI consumers. It has a bounded streamed body and local concurrency
guards. The active scripted Binary Search Lab uses pre-authored frames and does
not require that endpoint. Local server quotas and session state are
process-local. Public AI remains gated until eligibility, privacy, server-issued
ownership, shared quotas and cross-instance acceptance are complete.

### Release checklist

Confirm GitHub CI and Vercel preview for the exact reviewed commit. Check the
Vercel repository connection and Production Branch before pushing or merging:
a branch push can create a Preview, and a merge to the Production Branch can
deploy automatically. Remove Gemini credentials from Preview and Production.
Use a regular merge commit so all phase commits remain in history. Record the
last **verified public-safe** production deployment ID for rollback. Do not
promote or roll back to a build that can still call Gemini. If no eligible safe
rollback exists, publish a corrected public-safe build or disable public access
until one is ready. Vercel rollback uses the target deployment’s old settings.

## Key Features

- **Coding Tutor.** Ask a programming question, paste a complete problem, or share multiline code. PadhAI offers explanations, debugging guidance, and progressive hints in the learner’s language.
- **Optional coding workspace.** Open a side-by-side editor when you want to work on code. The standalone tutor remains the default.
- **Worked solutions.** Get Solution opens the approach, source, worked example, complexity, and edge cases inside the conversation. Continue asking questions in the same composer.
- **Optional Binary Search practice.** Select the preset to work on the original target-31 exercise and open the scripted Binary Search Lab. Its five language views (C, C++, Java, Python, and JavaScript) share the same scripted trace, controls, and animated pointers.
- **PadhAI design.** The landing page, cream and lavender palette, typography, logo, and light/dark theme are shared by the tutor and visualization.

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
    │   │   └── tutor/
    │   │       ├── route.ts               # Legacy Binary Search API
    │   │       └── v2/route.ts            # Active coding tutor API
    │   ├── workspace/page.tsx             # Redirects to /
    │   ├── globals.css                    # Light/dark editorial theme tokens & animations
    │   ├── icon.svg                       # PadhAI open-book + AI sparkle favicon
    │   ├── layout.tsx                     # Root HTML layout & metadata
    │   ├── manifest.ts                    # Web app manifest for PadhAI
    │   └── page.tsx                       # Landing and Coding Tutor entry
    ├── components/
    │   ├── brand/                         # PadhAILogo & PadhAILogoIcon components
    │   ├── landing/                       # LandingStage & LandingHeroIllustration
    │   ├── layout/                        # AppHeader, AppFooter & ThemeToggle
    │   └── learning/                      # CodingTutorApp, CodingTutorWorkspace, TutorMessage and ExecutionLabStage
    ├── lib/
    │   ├── backend/                       # Server-only Gemini client, limits, policy, schemas
    │   ├── frontend/                      # Tutor API clients and browser state helpers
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
- `POST /api/tutor/v2` — The active Coding Tutor API. See the contract below.
- `POST /api/tutor` — The legacy compatibility endpoint evaluates Binary Search reasoning for `[3, 8, 12, 17, 23, 31, 38, 42, 56]` (target `31`) with server-enforced turn, hint, clarification, and completion rules.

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
    │   ├── coding-tutor.test.ts           # V2 contract, state, safety and provider mocks
    │   ├── policy-and-limits.test.ts      # Tutoring limits, guards, Zod schemas, env, run summary
    │   ├── gemini-provider.test.ts        # Mocked @google/genai client, retries, error classification
    │   ├── tutor-api.test.ts              # /api/tutor & /api/health integration tests
    │   └── multilingual.test.ts           # Prompt & policy checks (English, Hindi, Hinglish, Tamil, Bengali)
    ├── execution/
    │   └── binary-search-execution.test.ts # 5-language line maps, bounds, midpoints [4,6,5], tokenizer
    └── frontend/
        ├── coding-tutor-app.test.tsx      # Active tutor, API actions, themes and Lab
        └── mindbridge-app.test.tsx        # Legacy fixed-lesson compatibility
```

### Tested Scenarios

- **Legacy Tutoring Policy & State Machine:** Turn 1 instant completion, incorrect -> correct recovery, partial reasoning progression, 3-turn auto-reveal, Turn 1 clarification capping session progression to Hint 1, spoiler suppression, explicit `Show Solution` turn consumption, post-completion `409` rejection, and `Start New Run` full reset.
- **Legacy Understanding Assessment:** `"Demonstrated Understanding"` (0 hints, unaffected by neutral clarification), `"Developing"` (with hints), and `"Getting Started"` (solution revealed), each with one targeted recommendation.
- **Security & Input Validation:** Empty submissions, off-topic/prompt-injection redirects, strict Zod schema rejection of manipulated client counters/oversized messages, API key scrubbing (`[REDACTED]`), and malformed Gemini JSON fallback responses.
- **Provider Reliability:** Missing configuration (`503`), rate limits/quotas (`429`), network timeouts/invalid key/model errors (`502`), transient retry behavior, and zero learner turns consumed on upstream errors.
- **Binary Search Lab:** Initial bounds `(0, 8)`, midpoint sequence `[4, 6, 5]`, values `[23, 38, 31]`, eliminated index ranges, final index `5`, 3 inspections, consistent state and line mappings across C, C++, Java, Python, and JavaScript, and lossless syntax highlighting.
- **Legacy Frontend UI & Accessibility:** Landing-to-Challenge transition, clickable array tile exploration, loading/error alerts, `Ctrl+Enter` keyboard submission, scripted Lab playback (`Play`/`Pause`, `First`, `Previous`, `Next`, `Restart`, speed selector, timeline slider, `Copy Code`, language persistence), theme toggle `aria-pressed`, and Reflection reset.
- **Multilingual Integration (Mocked):** Verifies multilingual adaptation rules in `BINARY_SEARCH_SYSTEM_INSTRUCTION` and identical policy/turn/hint enforcement across mocked English, Hindi, Hinglish, Tamil, and Bengali sessions.

### Test Commands

```bash
npm test              # Execute all tests once (non-watch)
npm run test:coverage # Execute tests with V8 statement, branch, function, and line coverage
npm run test:watch    # Interactive Vitest watch mode
```

The current workspace tests cover the real home-page entry point with mocked API responses,
including discussion, explicit solutions, topic changes, retryable failures, resets,
stale-response protection, the scripted Lab, and themes. The legacy lesson and backend
suites remain as regression coverage. Use `npm run test:coverage` for current totals.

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

## Available Scripts

- `npm run dev` — Start the Next.js development server.
- `npm run build` — Create an optimized production build.
- `npm run start` — Start the production server after building.
- `npm run lint` — Run ESLint checks.
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`).
- `npm test` — Run all Vitest suites without watch mode.
- `npm run test:coverage` — Run Vitest with V8 coverage reports.
- `npm run test:watch` — Run Vitest in interactive watch mode.

## Coding Tutor API

Send JSON to `POST /api/tutor/v2`. Generate a random UUID v4 for each conversation
(`crypto.randomUUID()` in the browser) and reuse it across actions. Treat the ID as
a private bearer value. The endpoint has no account-level access control.

| Action | Request fields | Success response |
| --- | --- | --- |
| `discuss` (default when omitted) | `session_id`, `message`, optional `code` and `code_language`. Send `expect_active: true` when continuing a known active problem. On the first successful discussion, optionally set `problem` or `preset: "binary-search-31"`. | `{ mode: "discussion", feedback, hint, snippet }`, where `hint` and `snippet` may be null. |
| `get_solution` | `session_id`, with an active problem established by a successful discussion | `{ mode: "solution", approach, source_code, explanation, dry_run, time_complexity, space_complexity, edge_cases }`. Explanation and edge cases are arrays of strings. |
| `reset` | `session_id` | `{ ok: true, reset: true }` |

Without a supplied problem or preset, the first relevant programming message
anchors the active problem. A clear request to study a different coding topic
moves the anchor and clears the previous topic's history, code, and worked
solution. Related concepts stay in the current discussion. Casual off-topic
messages get a friendly redirect and leave learning context intact. A reset or
new session also starts fresh. Topic classification is model-based and can
misread ambiguous requests.

Discussion response headers expose the presence of an active problem
(`X-PadhAI-Active-Problem`), the optional preset (`X-PadhAI-Preset`), the
optional URI-encoded topic label (`X-PadhAI-Topic`), and intentional switches
(`X-PadhAI-Topic-Switched`). The JSON response fields remain compatible with
existing v2 clients. `X-PadhAI-Session-Unavailable` identifies a missing or
expired context that requires an explicit new conversation. With
`expect_active: true`, a continuation after server restart receives a conflict
instead of implicitly establishing a new problem.

The server validates each action's fields and maintains context internally.
Discussion can continue after any number of turns, hints, clarifications,
correct answers, or explicit solution requests. Discussion prompts guide
learners toward the Get Solution control when they ask for a full answer in chat.

Errors have the shape `{ ok: false, error: string }`. Handle `400` for invalid
input, `413` for oversized bodies, `409` for session conflicts such as expired
sessions or overlapping requests, and `429` for throttling. Honor `Retry-After`
when present. Provider failures and rejected replies return `502`. Missing Gemini
configuration and temporary local capacity exhaustion return `503`.

### Context and resource budgets

- Requests are limited to 192 KiB of UTF-8 JSON. Message and problem fields each
  allow 12,000 UTF-16 code units. The code field allows 16,000.
- Each session retains the active problem, a topic label of up to 160 code units,
  the latest explicit code or code from backtick-fenced blocks, and up to eight
  complete learner/tutor exchanges totaling 24,000 code units. Old exchanges
  are dropped whole. Explicit code takes precedence over code in the same
  message. Use the code field for unfenced code that should outlast the history.
- Only the most recent worked solution is retained. Its approach (2,400 code
  units), source code (10,000), explanation (twelve steps of up to 1,200 each),
  dry run (2,400), and complexity notes (800 each) total at most 30,800 code
  units. Edge cases are included in the API response only. Follow-up discussion
  receives these exact validated fields even after chat history rolls out.
- A session stores at most 82,960 code units of topic, problem, code, history
  and worked-answer text. A discussion request can add up to 12,000 code units
  of current message text for a maximum of 94,960 before JSON escaping and
  fixed prompt instructions. Worked-answer context is omitted from future
  solution generation.
- Gemini output budgets are 2,048 tokens for discussion and 8,192 for solutions.
  Raw replies over 64,000 code units are rejected. Discussion feedback and hint
  limits are 3,200 and 1,200 units. An illustrative snippet is limited to 400 units
  and six lines.
- The v2 rate limit is 25 valid requests in a sliding minute per client IP,
  including resets. The shared process-local stores cap sessions and rate-limit
  keys at 2,000 entries each and retain up to 10,000 expired or evicted session
  IDs. Sessions expire after 30 minutes of inactivity. Each process allows up to
  32 concurrent v2 generations and one generation per active session.
- Context is process-local and lost on restart. Separate instances have separate
  state and rate limits. Evicted session IDs can be forgotten once tracking fills.
  IP-based throttling depends on trusted proxy headers and clients sharing an IP
  share a budget.

### Gemini and the Phase 1B frontend

The server selects a separate system instruction and response schema for each
mode. Learner content is serialized as untrusted user data. Strict response
validation, output shape checks, snippet limits, preset spoiler checks before
its solution is viewed, and secret scrubbing reduce exposure. Discussion may
explain targeted parts of a viewed solution. A verbatim replay check catches
saved code of 24 or more characters. Paraphrases, short complete answers, and
answers assembled across multiple replies can still slip through. Rejected
output leaves saved conversation content intact. Code is treated
as text throughout. Only send learner code that may be shared with Gemini.

The home page opens the v2 Coding Tutor workspace on demand. The browser
keeps up to 48 visible messages or worked-solution cards in memory and
keeps the session UUID out of URLs and storage. Reloading closes the local
transcript. New Conversation requests a server reset, then rotates the UUID
once the reset succeeds. Failed message and code drafts stay editable. The
composer remains available after a correct answer or a worked solution.

Get Solution is enabled only for a server-confirmed active problem. The
The scripted Binary Search Lab is loaded on demand only for the active `binary-search-31`
preset, and opens through its own button. It uses the original scripted frames
and language views. The legacy fixed-lesson frontend remains in the repository
for compatibility tests and is no longer mounted by the home page.


## Phase 2 coding workspace

Open **Code editor** from the tutor. Desktop has a split view with a drag handle.
Focus that handle and use the left/right arrows or Home/End to resize from the
keyboard. Smaller screens use **Discussion** and **Editor** view buttons.
**Expand editor** gives the draft the workspace width. Collapsing the editor
keeps both the conversation and the draft.

CodeMirror 6 provides line numbers, syntax highlighting, indentation, bracket
matching, search, and undo/redo. Tab indents. Press Escape and then Tab to move
focus out of the editor. Each supported language has one separate draft and
an optional starter:

- C (`main.c`)
- C++ (`main.cpp`)
- Java (`Main.java`)
- Python (`main.py`)
- JavaScript (`main.js`)

CodeMirror's documented mobile and keyboard support, composable editing
extensions, and independent language modules fit this client-only Next.js
workspace. Monaco offers broader VS Code-style language services and worker
integration, while its FAQ excludes mobile browser support. CodeMirror and
its language modules load on demand from the application's own build.
[CodeMirror features](https://codemirror.net/) · [Monaco FAQ](https://github.com/microsoft/monaco-editor#faq)

Drafts live only in the current browser tab, one per language up to 16,000
UTF-16 code units each. Reloading clears them. A topic change or successful
New Conversation keeps prior drafts and blocks sharing each one until the
learner chooses **Use this draft here**. Older topic messages are still
readable, with their code available to copy.

**Discuss My Code** sends a question, the current source, and its selected
language via `discuss`. Ordinary messages never attach the editor draft.
The server retains previously shared code for follow-up context within the
existing code budget, and clears or replaces it when the active topic changes.
The optional language is one of `c`, `cpp`, `java`, `python`, or
`javascript` and is accepted only with a code field. Editing makes no network
requests. **Get Solution** remains the sole solution action.

Use **Add to editor** on a tutor snippet or worked answer, choose the matching
language, and confirm the append. Existing text stays intact. The editor
provides editing and syntax display only. Source is treated as text and is
never executed. The optional Binary Search Lab continues to show
its independent scripted trace for that preset.

## Phase 7 educational dry runs

Select **Request Educational Dry Run** in the editor to share the current code
and optional question with PadhAI. A chat request can also ask for an educational
dry run and include the source for that turn. A supported binary search question
without attached code can show a deterministic Python reference using the existing
visualization engine. The scripted Binary Search Lab still offers its original
five language views.

A dry run is either a deterministic reference example or an AI-generated
illustration. The tutor can return steps alongside its existing response in one
Gemini request. The server binds them to the source submitted on that turn, or
to the exact code supplied by an explicit worked solution. The browser displays
an immutable source snapshot while learners continue editing. The editor is a
practice and discussion workspace. Neither the editor nor the dry run runs code.

The card can highlight source lines, show variable snapshots and changes,
conditions, loop iterations, conceptual calls and returns, and optional static
array, matrix, list, stack, queue, tree, graph, and dynamic programming snapshots.
The conceptual call stack supports recursive calls. Manual playback, autoplay,
speed, restart, and scrubbing are local to each card. Reduced-motion preferences
disable autoplay. Discussion supplies a guided prefix of up to two steps and
strips return steps and conceptual output. Explicit **Get Solution** can include
a worked walkthrough. Textual guidance remains available when the plan fails validation.

Plans are bounded to 24 KiB serialized, 26 steps, 8,000 source code units,
120 source lines, eight variables per step, and eight nested calls. The server
and viewer validate the contract, line references, call stack shape, and diagram
relationships. The checks cannot prove that model values follow the actual source
or prevent every spoiler in explanation text, labels, or initial values.

The compiler, native runtime tracing, execution-based tests, and worker deployment
are outside the current release scope. The previous adapter remains in Git history
and the [development roadmap](ROADMAP.md) records future reconsideration.

## Phase 4 educational visualizations

A tutor reply can include a question-specific educational diagram. The existing
v2 JSON response may add `visualization: { plan, playback }` to a discussion
or worked solution. Existing replies need no new fields. This feature does not
open the editor or run a learner program.

| Family | Supported examples |
| --- | --- |
| Indexed arrays | Visits, comparisons, swaps, and inclusive search ranges |
| Sorting and searching | Bubble, insertion, and selection sort; linear search and binary search |
| Binary trees and BSTs | Parent/child links, inorder, preorder, postorder, and level-order traversals; strict BST lookup and insertion |
| Graphs | Directed or undirected weighted or unweighted edges; BFS with its queue and DFS with traversal edges |
| Linked lists | Acyclic singly or doubly linked chains, null endpoints, insertion, deletion, walking and pointer reversal |
| Stacks and queues | LIFO push/pop and FIFO enqueue/dequeue with endpoint labels |
| Recursion | Enter and return events, active stack, call arguments as labels, and optional returned values |
| Dynamic programming | One- or two-dimensional tables, explicit dependency cells, and updates |

Gemini can return a compact JSON plan as a string in the same structured tutor
response. This keeps the provider schema shallow while preserving a strict,
versioned, discriminated contract in the application. The backend validates the
plan and checks its relationships before returning it. A lazy React/SVG/HTML
card checks it again before rendering. Invalid plans are omitted while the
ordinary tutor reply remains visible. Plan content is never interpreted as
HTML, CSS, SVG markup, JavaScript, or rendering instructions. No visualization
dependency was added. [Gemini structured output limits](https://ai.google.dev/gemini-api/docs/structured-output)

The engine computes transitions for the supported algorithms and operations.
Tree checks reject cycles, multiple parents, unreachable nodes, and duplicate
or out-of-order BST keys. Graphs reject dangling and duplicate edges and
self-loops. Linked-list pointers are derived from the validated order, and the
card carries both endpoint names and null links. DP dependencies must already
contain a value. The model supplies the educational labels, recursion call
descriptions, and DP values. Explicit English, Hindi, or Hinglish requests also select the
matching deterministic step captions. Natural-language responses can still
vary with the model. The engine cannot prove that those values or the
tutor's explanation follow the intended formula.

A plan is limited to **8,192 UTF-8 bytes**, **32 rendered frames**, **12 nodes**
for tree, graph, list and recursion examples, and **24 graph edges**. Array,
stack, and queue inputs have at most **16 items**; search plans allow **12**
and sort plans allow **6** to keep every comparison and swap within the frame
budget. DP allows **32 cells**, a maximum of **6 rows and 8 columns**, **24
updates**, and **5 dependencies per update**. Titles and descriptions are
limited to **90 and 300 characters**, value labels to **36**, and call labels
to **60**. Data depth is fixed by the contracts. Previous visualization plans
and frames are excluded from subsequent Gemini prompts and the in-memory
tutor history. The browser keeps them only with the existing capped transcript.

Discussion diagrams use guided playback. Generated sorting and searching plans
show at most the initial structure and one operation. Guided linked-list
reversal also stops after one pointer change. Other guided diagrams stop
before a complete traversal or generated end state, and manually supplied
future table updates and recursion return values are removed. Get Solution
alone can return a complete worked diagram. These checks limit mechanical
spoilers. Model-written text, labels or initial data can still reveal a result.
There is no guarantee of semantic spoiler prevention.

Cards support manual stepping, restart, a keyboard-accessible timeline,
optional autoplay, and speed controls. Reduced-motion users retain manual
controls. Static cards omit playback. Long diagrams scroll within their card,
and graph/tree/list diagrams provide readable text equivalents. The original
Binary Search Lab remains a scripted preset. The Phase 7 dry run can reuse the same educational visualization operations.

## Voice input

On a secure origin (HTTPS or a trusted localhost), a browser that exposes
`SpeechRecognition` or `webkitSpeechRecognition` can dictate into the Coding
Tutor composer. Choose **English (India)** or **Hindi (India)** and select
**Start voice input**. While listening, the browser's interim text is previewed
when available. Stop to append its final text after the current draft, or cancel
to discard this dictation. Keep typing during dictation and edit the draft
before selecting **Send message**. The app caps dictation at 30 seconds plus a
two-second finalization window and 4,000 UTF-16 code units, within the existing
12,000-unit message limit. The text box keeps the learner's draft if all remaining
space is used, including typed text added while the browser was listening.

India locales are recognition preferences. Accuracy, language availability,
script and code-switching depend on the browser and device. The composer accepts
Devanagari and Romanized Hindi as returned or edited. There is no dedicated
Hinglish mode. Try the locale matching most of the sentence and review technical
terms, names, and mixed-language recognition before sending.

Chrome desktop and Android advertise the API. Edge availability depends on its
version, configuration, and speech service. Safari on macOS, iOS and iPadOS
uses WebKit's prefixed API and Apple's speech engine, subject to Siri and
device settings. Firefox 160 introduced on-device speech recognition on desktop,
with a browser-managed model download where needed. Firefox on Android lacks
documented support. Embedded browsers and device policy may restrict access
even when detection succeeds. Typing remains available.
[Compatibility data](https://github.com/mdn/browser-compat-data/blob/main/api/SpeechRecognition.json) ·
[Microsoft Edge](https://learn.microsoft.com/en-us/microsoft-edge/web-ai/speech-recognition-api) ·
[WebKit](https://webkit.org/blog/11648/new-webkit-features-in-safari-14-1/#web-speech-api) ·
[Mozilla](https://support.mozilla.org/en-US/kb/speech-recognition-firefox)

Some browsers send speech to their vendor's recognition service and require an
internet connection. Some can use device processing, potentially after a model
download. PadhAI lets the browser choose, so device-only processing, offline
use, retention practices and unlimited usage are vendor-dependent. The app does
not record, store, or upload audio, log transcripts, or call Gemini to transcribe.
Only submitted text follows the existing tutor request flow. Dictation adds no
application speech-service subscription or per-request billing integration.
[Web Speech API guide](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)

## Adaptive tutoring

Phase 8 keeps a small learning state with the current coding conversation. The
tutor can use recent teaching approaches, an objective, demonstrated understanding,
open misconceptions, and a concept to revisit. These are tentative observations
about the current topic. PadhAI does not assign a mastery score or create a
permanent learner profile.

Use **Ways to follow up** to draft a simpler explanation request, example,
diagram, hint, or deeper explanation. The controls preserve typed text and wait
for **Send message**. You can also write a request directly. Try “Please reset my
teaching preferences” or “Please clear your learner assessment” to clear the
corresponding session state. Ask the tutor to correct a specific inference in
ordinary language. An understanding check is optional. For example, say “Skip
understanding checks” or “Please quiz me.”

The server validates learning updates from the same Gemini reply that provides
the explanation. Each observation needs an exact quote from the current
learner message or newly shared code. A question alone is insufficient.
A misconception stays open until new learner evidence supports a correction
or the learner rejects the inference. Topic changes clear observations and
retain stated teaching preferences. **New Conversation** clears both. Learning
metadata remains server-side. Session TTL, technical quotas and the explicit
**Get Solution** gate continue to apply.

Learning state is capped at 5 KiB serialized per session, with one objective,
one familiarity observation, one revisit item, four misconceptions and four
recent strategies. Provider updates are capped at 3 KiB. Recent hints and
explanations use the existing eight-exchange, 24,000-character history budget.
Quote matching grounds the source of an observation. It cannot prove the model’s
interpretation of that quote. If a visualization is invalid the prose remains.
Binary and linear search can display deterministic reference dry runs.

## Optional active learning

Ask PadhAI for a practice question, a concept check, or a quiz. For example,
“Please give me a beginner practice question about queue order” or “Quiz me on
linked lists.” The **Ways to follow up** control can draft a request. It leaves
sending and code sharing under the learner's control.

Assessments can use single choice, multiple selection, true/false, or short
reasoning. Questions can include a read-only code sample, output prediction,
or a static educational diagram. The server stores the answer key or rubric
and returns only the currently available question. It grades objective answers
locally against that key. Short reasoning uses one additional Gemini call and
is labeled AI-assisted feedback. Neither path executes code or assigns an
academic grade. Generated questions and keys can contain semantic errors even
when structurally valid.

Submit explicitly, advance after feedback, skip any card, or draft a new
practice question without overwriting the chat composer. One current card or
quiz per session contains up to three questions and expires after 15 minutes.
The structured plan is limited to 16 KiB and a short answer to 1,200 code units.
At most four recent outcomes inform later teaching. Typed answers are not
stored in session history. Short answers are sent to Gemini for that turn.
Topic switching and **New Conversation** clear the relevant assessment state.

Practice is opt-in. It uses separate examples and leaves the usual **Get Solution**
gate in place for the active exercise. The scripted Binary Search exercise
keeps its existing guided workflow. Schema validation cannot guarantee semantic
spoiler prevention or model accuracy.

## Personalized learning memory and revision

Open **Learning memory** from the Coding Tutor workspace. Memory starts off.
Enabling it saves topic labels, short tutor observations, recent practice
outcomes, revision dates and teaching preferences in this browser profile.
Tutor observations are tentative. Objective results describe the outcome against
a question's answer key. Open reasoning is AI-assisted feedback. A conversation
or manual review does not establish understanding.

- **Prepare resume message** starts a fresh conversation when needed and drafts
  a message for you to send. Only sending the unchanged prepared message shares
  selected saved context with Gemini. Normal discussion still works without
  memory. New Conversation clears the live conversation and leaves saved memory
  available. A resume does not restore a transcript, code, solutions or practice cards.
- **Disable learning memory** pauses saving and context sharing while keeping
  saved records. You can export JSON, remove tutor observations, confirm a topic
  deletion, or clear all memory and turn it off. A fresh opt-in is needed after
  clearing. Deletion applies to this browser's records. It cannot retract a
  request already sent to the tutor or delete a downloaded copy.
- Raw chat, source code, audio, credentials, live session IDs and answer keys
  are outside the storage schema. Tutor summaries use restricted text. Common credential shapes, UUIDs, some
  source-like text and copied learner phrases are filtered. Free-text summaries
  can still include incorrect or identifying details. People using the same browser
  profile or scripts running on the same site may be able to read local data.
  Clearing site data, private browsing, storage errors and switching devices
  can make records unavailable. There is no cloud synchronization.

Storage uses one localStorage record (schema v2) with Web Locks for atomic
read–update–write operations across same-origin tabs. Storage events refresh
other open dashboards; consent generations invalidate old writes after disable,
deletion or observation removal. IndexedDB provides transactions and asynchronous
reads, but its database lifecycle and migrations are more involved for one small
snapshot with no indexes. Secure-context Web Locks are required for memory.
If storage is unavailable or blocked, ordinary tutoring continues. The
decoder understands the v1 shape without preferences and upgrades it on the next
write. Invalid or newer records require explicit clearing and are preserved until
then. Memory-bearing requests also check consent under the same lock immediately
before dispatch. Missing or rejected locks fall back to ordinary discussion or
grading without optional memory. A storage error can prevent a requested
settings change from saving, and the dashboard reports the failure. Retention is capped at 24 topics, 3 misconception observations and 4 results
per topic, 96 recent deduplication keys and 64 KiB total. Topic keys use exact
normalized labels within the coding domain, preserving punctuation. Labels may
remain separate when the tutor chooses different names for the same concept.
Only a 1 KiB structured slice for one topic can be sent on resume, with no
additional Gemini generation for saving, scheduling or opening the dashboard.

Revisions use elapsed 24-hour days on UTC timestamps and display dates in local
time. Open misconceptions and revision recommendations enter the due queue.
Difficulty schedules a review in one day. Objective success without unresolved
misconceptions starts at three days, then doubles the current interval up to 14
days. Other reviewed items keep their current interval with a one-day minimum.
Marking a review complete changes the schedule without creating assessment
evidence. Opening a card leaves the schedule alone. Very far-future due dates
are treated as due after a substantial backwards clock change. This is a
product heuristic whose long-term learning effectiveness has yet to be validated.

### Natural multilingual interaction and tutor audio

Ask for English, Hindi in Devanagari, Romanized Hindi, or Hinglish. An explicit
switch takes effect for the current reply and subsequent turns in that session.
New Conversation clears the session choice. An authorized topic resume can
apply a saved language and optional Hindi script preference. Assessment feedback
uses the question's language and script. Generated prose and diagrams can still
drift. Programming syntax, identifiers, and literal outputs should stay intact.

Dictation uses the browser's existing English (India) or Hindi (India) locale.
The Hinglish attempt option uses English (India) too. Browsers can mishear mixed
speech, vary the writing script, or use a remote recognition service. After a
network or recognition interruption, finalized words may be kept in the editable
draft. Device keyboard dictation and typing remain available.

Use **Listen** on a tutor reply to hear its visible explanation. Controls show
actual starting, speaking, paused, finished, or error states, with pause, resume,
stop, restart and voice and speed choices. Voice and speed apply on restart and
are kept in memory for the current workspace. PadhAI only selects matching voices
the browser reports as local. The available voices and pronunciation depend on
the device and browser, and playback is unavailable when a matching voice is
missing. Voice playback omits source blocks and link destinations, keeps useful
inline terms, and caps the spoken excerpt at 2,800 characters. Visible code and
visualizations remain available to inspect.

Dictation and tutor audio stop one another. Navigation, conversation reset and
topic changes clear playback. PadhAI does not store audio, initiate microphone
capture or playback automatically, or make extra tutor requests for speech.
