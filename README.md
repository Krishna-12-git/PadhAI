# PadhAI

[Development roadmap](ROADMAP.md)


> *Learn differently. Think independently.*

PadhAI is an adaptive AI tutor that guides your thinking, speaks your language, and turns complex concepts into meaningful understanding. Built with Next.js App Router, React 19, TypeScript, Tailwind CSS v4, and the Google Gemini API.

## Key Features

- **Coding Tutor.** Ask a programming question, paste a complete problem, or share multiline code. PadhAI offers explanations, debugging guidance, and progressive hints in the learner’s language.
- **Optional coding workspace.** Open a side-by-side editor when you want to work on code. The standalone tutor remains the default.
- **Worked solutions.** Get Solution opens the approach, source, worked example, complexity, and edge cases inside the conversation. Continue asking questions in the same composer.
- **Optional Binary Search practice.** Select the preset to work on the original target-31 exercise and open the deterministic Execution Lab. Its five language views (C, C++, Java, Python, and JavaScript) share the same scripted trace, controls, and animated pointers.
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
- **Binary Search Execution Lab:** Initial bounds `(0, 8)`, midpoint sequence `[4, 6, 5]`, values `[23, 38, 31]`, eliminated index ranges, final index `5`, 3 inspections, consistent state and line mappings across C, C++, Java, Python, and JavaScript, and lossless syntax highlighting.
- **Legacy Frontend UI & Accessibility:** Landing-to-Challenge transition, clickable array tile exploration, loading/error alerts, `Ctrl+Enter` keyboard submission, Execution Lab playback (`Play`/`Pause`, `First`, `Previous`, `Next`, `Restart`, speed selector, timeline slider, `Copy Code`, language persistence), theme toggle `aria-pressed`, and Reflection reset.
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
Execution Lab is loaded on demand only for the active `binary-search-31`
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
never executed. The optional Binary Search Execution Lab continues to show
its independent scripted trace for that preset.

For a future compiler phase, the editor already exposes a bounded source and
language snapshot. A separate execution API can accept that snapshot and
return structured execution results from an isolated worker without altering
the tutor contract or the scripted Binary Search Lab.

## Phase 3 code execution

**Run Code** sends the current source, language, and optional multiline stdin
to `POST /api/execute`. The editor retains only the most recent result. A
changed source, input, or language marks that result as earlier and disables
sharing. A topic switch or New Conversation discards the local result and
ends local waiting. **Stop waiting** does the same for a pending request
without claiming to cancel the remote job. Copy and Clear Output are local
actions. **Discuss Execution Result** explicitly sends the matching source
and up to 2,400 characters from each nonempty output field to the tutor
in Discussion Mode. Diagnostics are structured, untrusted data for that turn and
are excluded from retained conversation history. Stdin is excluded from the tutor request as a field,
although program output can echo it. Get Solution remains a separate action.

### Provider and setup

The adapter targets an operator-controlled **Judge0 CE** deployment. It uses
the asynchronous submission API and checks that anonymous authentication
is rejected, the configured credential is accepted, networking is disabled,
and the runtime matches before sending source. Self-hosted Judge0 CE is GPLv3 and
has no per-call API subscription fee; hosting and operating a separate Linux
worker still cost money. The official hosted pricing page and RapidAPI
listing describe separate paid or usage-billed plans. Public demos and
marketplace origins are outside this adapter's setup. Piston is a credible
MIT-licensed self-hosted option with Isolate and resource limits; its public
service requires approval for qualifying non-commercial educational projects.
Its synchronous execution interface would need a separate adapter.
[Judge0 API and license](https://ce.judge0.com/) ·
[Judge0 releases and security fixes](https://github.com/judge0/judge0/releases) ·
[Judge0 hosted pricing](https://judge0.com/) ·
[RapidAPI prices](https://rapidapi.com/judge0-official/api/judge0-ce/pricing) ·
[Piston API and isolation](https://github.com/engineer-man/piston)

Execution starts disabled. To enable it, an operator needs a patched,
authenticated, private Judge0 CE service on a dedicated worker host. Use a
current patched release or compatible distribution, review its security
advisories, keep worker and API configuration consistent, and confirm the
runtime catalog below. The adapter requires the listed IDs and names.
Stock installations may expose different versions and will fail closed for
mismatched entries. The published catalog identifies the contract; this app
does not submit programs there. [Official runtime catalog](https://ce.judge0.com/languages)

| Language | Judge0 ID | Runtime |
| --- | ---: | --- |
| C | 103 | GCC 14.1.0 |
| C++ | 105 | GCC 14.1.0 |
| Java | 91 | JDK 17.0.6 (`Main` entry class) |
| Python | 113 | Python 3.14.0 |
| JavaScript | 102 | Node.js 22.08.0 |

Set `JUDGE0_URL` to the trusted HTTPS origin and `JUDGE0_AUTH_TOKEN` to the
provider's server-side credential. Local development alone allows HTTP on
loopback. Keep the API behind authentication and network controls, require
`allow_enable_network=false` and `enable_network=false`, keep the worker off
sensitive networks and mounts, block worker egress with infrastructure
controls, and restrict the service to the required catalog. Disable additional
files, callbacks, compiler flags and command-line customization on the service
where supported. Validate the sandbox and the five runtimes on the actual
deployment before making execution public. Treat the worker as disposable
and keep application secrets outside it. Judge0 uses Linux Isolate; the
application's preflight checks the API configuration, not host isolation.
[Judge0 worker implementation](https://github.com/judge0/judge0/blob/v1.13.1/app/jobs/isolate_job.rb)

### Development infrastructure findings

The official CE 1.13.1 deployment targets Linux and its published Compose
stack uses privileged services. Docker Hub's CE 1.13.1 image metadata lists
Linux amd64 only. Docker Desktop on Apple Silicon runs Linux
containers in a VM, and x86 emulation does not establish that Isolate and
its cgroups enforce limits. The stock release seeds older runtimes than
this app's catalog, including Node.js 12 and Python 3.8. A stock install is
therefore not a complete setup for PadhAI. Avoid hosting the worker beside
personal files, credentials, or production applications.

The lowest-cost path is to reuse an isolated x86-64 Linux host with a
compatible authenticated Judge0 deployment and the required runtime catalog.
A small disposable x86-64 VPS is an option when approved, but it still needs
deployment and maintenance. Managed Judge0 removes part of that work but
requires confirming price, runtime catalog, and authentication and network
controls with the service. Piston needs a new adapter and also uses a
privileged Linux sandbox in its documented container setup.
[Official Compose requirements](https://github.com/judge0/judge0/blob/v1.13.1/docker-compose.yml) ·
[Stock runtime seed](https://github.com/judge0/judge0/blob/v1.13.1/db/languages/active.rb) ·
[Docker on Apple Silicon](https://docs.docker.com/desktop/features/vmm/)

### Limits and deployment

The JSON body must arrive within four seconds and is capped at 160 KiB, the source at 16,000 UTF-16 code units, and
stdin at 8,000. Upstream bodies are capped at 1 MiB. Each returned text field
is capped at 12,000 code units and carries a truncation indicator if shortened.
Judge0 receives a single run with 3 CPU seconds, 6 wall seconds, 256,000 KB of
aggregate runtime memory, 32 processes/threads and 128 KB per file. Compile
limits are controlled separately by the Judge0 worker. The HTTP deadline is
20 seconds with up to 15 status reads at one-second intervals. The adapter
only submits once per request. Time, memory and exit code display only when
reported. Judge0 CE does not provide a distinct memory-limit status in its
standard status catalog, so memory errors with generic provider statuses stay
classified as runtime errors.

Limits apply per application process: at most three concurrent requests,
20 starts per minute overall and five per client per minute. On Vercel the
client scope uses its forwarding header; other environments share the
five-start bucket. Completed request IDs are remembered for two minutes
and identical in-flight snapshots are deduplicated per client scope. An ambiguous
submission keeps its fingerprint blocked for two minutes to prevent an immediate
retry with a different run ID. This
is unauthenticated and does not enforce distributed limits; use authenticated
traffic, a distributed quota and a provider-side queue/cost cap before public
deployment. The Next.js route uses the Node.js runtime and a 25-second maximum
duration; Vercel must be able to reach the separate provider. Queue latency
and worker uptime depend on the actual deployment. Credentials stay on the
server, provider failures are normalized, output is rendered as text, and
the application never executes the program itself.
[Vercel function duration](https://vercel.com/docs/functions/configuring-functions/duration)

## Phase 4 educational visualizations

A tutor reply can include a question-specific educational diagram. The existing
v2 JSON response may add `visualization: { plan, playback }` to a discussion
or worked solution. Existing replies need no new fields. This feature does not
open the editor, depend on Judge0, or trace a running learner program.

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
Binary Search Execution Lab remains a scripted preset. Real arbitrary-program
tracing and execution worker deployment remain outside this phase.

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
