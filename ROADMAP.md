# PadhAI development roadmap

Use one of these statuses for each item: Completed and verified, Implemented but awaiting functional verification, In progress, Deferred with explicit blocker, Planned, or Production acceptance pending.

Update this tracker at every checkpoint. Record the commit, evidence, known limits,
dependencies, and acceptance criteria. Interfaces, fixtures, and mocks count as
implementation evidence. Functional acceptance requires the real integration.

## Checkpoints

| Commit | Scope | Status and evidence |
| --- | --- | --- |
| `13fa985` | Premium UI 2.0 public demo | Completed and verified. PR #4 merged into main, and Vercel deployment `BAU1brcoZeXMevkKtRKbqTtXz6QR` succeeded. Hosted AI remains disabled. |
| `a9e9fc5` | Conversation-first public demo | Completed and verified. Superseded the deterministic Learning Lab as the public entry point. |
| `bba07ce` | Phase 11 natural multilingual interaction | Completed and verified for the implementation checkpoint. Genuine multilingual recognition and audible speech quality remain open. |
| `cd9222a` | v2 tutor and conversational workspace | Completed and verified. Discussion, bounded context, and explicit Get Solution have automated regression coverage. Semantic spoiler prevention and language consistency remain open. |
| `d986243` | Coding workspace | Completed and verified. Editor drafts, language loading and code-context isolation have regression coverage. |
| `07b0d90` | Secure execution integration | Implemented but awaiting functional verification. Mocked execution and unconfigured-worker behavior were verified. No genuine execution acceptance. |
| `50fbc89` | Educational visualization engine | Completed and verified for the checkpoint scope. 170 tests, 92.37% line coverage, desktop/tablet/mobile fixtures, and targeted live Gemini examples. Owner verified the default build. Model omissions, language drift, unsolicited code and semantic spoiler risks remain open. |
| `e9384cb` | Phase 10 and 10A learning memory | Completed and verified for the checkpoint scope. 243 tests, 93.23% line coverage, owner-verified Turbopack build. |
| `cfa09ef` | Phase 9 active learning | Completed and verified for the checkpoint scope. 210 tests, 92.63% line coverage and owner-verified Turbopack build. |
| `36f7bea` | Phase 6 voice input | Implemented but awaiting functional verification. 181 tests, 92.33% line coverage, and mocked speech verified in desktop, tablet and mobile browser viewports. |

## Voice input acceptance

**Implemented but awaiting functional verification.** Composer tests cover editable
results, draft preservation, explicit submission, errors, cancellation, limits and
conversation isolation. Browser fixtures covered keyboard activation, both themes,
permission denial, unsupported capability, and responsive layout. Native browser
recognition started with generated English, Hindi, and mixed-language audio tracks
but returned `network` on all three. The physical microphone was never accessed.
Accept after one supported browser session confirms actual dictation in English
and Hindi and documents mixed-language results. Broader browser, physical-device,
and screen-reader checks remain part of production acceptance.

The one-off Webpack build passed. The sandboxed default Turbopack build could
not bind a worker port (`Operation not permitted (os error 1)`). Both dependency
audits reported zero vulnerabilities. There are no new dependencies. Webpack
workspace JavaScript grew by 2,070 gzipped bytes against the Phase 4 checkpoint.

## Educational dry runs

**Completed and verified for the implementation checkpoint.** Phase 7 is
recorded at `24b700f` on `feature/padhai-v2-educational-tracing`.
It replaces real execution and native debugging with bounded educational
walkthroughs. The suite passed all 181 tests with 92.35% line coverage. Browser
fixtures covered desktop, tablet, and mobile viewports, and two final Gemini
smoke requests returned guided and worked walkthroughs tied to the correct
source snapshots. The default build hit the sandbox port restriction and the
one-off Webpack build passed. Provider omissions and model-authored semantics
remain limits. Public hosting must add zero infrastructure cost. Genuine speech,
physical device and screen-reader verification remain separate acceptance items.

## Archived for future reconsideration

The owner removed compiler execution, execution-based manual and predefined test
cases, native tracing, live runtime breakpoints, and commercial or self-hosted
worker infrastructure from the current release. These items are not completed.
The private Judge0 implementation remains in Git history at `07b0d90` and in
the approved baseline `36f7bea`. No worker passed genuine functional verification.

If the owner reopens this scope, acceptance still requires authenticated isolated
execution across C, C++, Java, Python, and JavaScript, blocked network access,
CPU, memory, process, file, output, and timeout enforcement, real stdin and error
coverage, and opt-in diagnostic sharing. Native tracing would also require
language-specific line, variable, call-stack, data-structure and breakpoint
support with clear provenance. Recheck zero-cost availability, deployment, and
runtime restrictions before starting.

## Adaptive learning

**Completed and verified for the implementation checkpoint.** Phase 8 is
recorded at `2418b44` on `feature/padhai-v2-adaptive-learning`.
It adds bounded in-memory topic evidence, revisable misconception observations,
explicit session preferences, optional follow-ups and deterministic linear-search
walkthroughs. All 196 tests passed with 92.52% line coverage. Browser fixtures
covered both themes at desktop, tablet and mobile widths. The one-off Webpack
build passed after the default build hit the sandbox port restriction.
Live Gemini sampling covered beginner, repeated confusion, correction,
intermediate and advanced turns. Gemini sometimes reused analogies after the
server suggested a different method or drifted from the learner's latest
language. Quote checks establish where evidence came from, while interpretation
and teaching quality remain production acceptance items.

## Active learning and assessments

**Completed and verified for the implementation checkpoint.** Phase 9 is
recorded at `cfa09ef` on `feature/padhai-v2-active-learning`.
Optional practice includes single choice, multiple selection, true/false,
short reasoning, code reading, output prediction and eligible static diagrams.
One server-owned assessment is active per session. Objective answers are graded
locally. Open reasoning has labeled AI-assisted feedback. All 210 tests passed
with 92.63% line and 83.40% branch coverage. Mocked browser fixtures checked
desktop, tablet and mobile widths in both themes. Live smoke tests passed an
incorrect-to-correct FIFO retry, a multiple-select code-reading question, and
a Hindi reasoning question and evaluation. Earlier tests found a near-duplicate
retry, imprecise printer completion wording and Hindi script drift.
Generated question meaning, rubric correctness, alternate reasoning, semantic
spoilers, language consistency and broader assessment sampling remain acceptance
items. Default Turbopack hit the sandbox port-binding restriction and the
one-off Webpack build passed. No paid services or dependencies were added.

Continue evaluating question diversity, format coverage, difficulty adaptation,
answer-key semantic validation and open-ended feedback across future subjects.

## Personalized learning memory and revision

**Completed and verified for the implementation checkpoint.** Phase 10 was
recorded at `e9384cb` on `feature/padhai-v2-learning-memory`. Browser-local opt-in,
bounded v2 records, local revision dates, explicit resume, topic deletion,
observation removal, export and an independent reset are implemented. A bounded
single-topic context goes to Gemini only on explicit resume submission. Web
Locks serialize localStorage writes across tabs; browsers without secure-context
Web Locks continue with session-only tutoring. Deterministic tests exercise
migration, corruption, quota failure, concurrent updates, deduplication,
late writes and revision date boundaries.

Verification recorded 220 passing tests and coverage of 91.63% lines, 88.22%
statements, 82.25% branches and 83.83% functions. Lint, typecheck, diff checks,
both dependency audits and the one-off Webpack production build passed. Default
Turbopack failed in the sandbox while binding its PostCSS worker port with
`Operation not permitted (os error 1)`. Browser fixtures passed at 1440, 820
and 390 pixels in both themes, including reload/resume, cross-tab pause,
export, explicit review and deletion. A live Gemini FIFO exercise was graded
locally, remained in memory after reload, and informed a Hindi follow-up that
targeted the saved misconception. An earlier live output used underscored
labels, which now have regression coverage. A prose-only practice response
also occurred before a structured retry. Neither example establishes general
teaching or answer-key quality.

**Completed and verified for the Phase 10A hardening checkpoint.** These changes were included in `e9384cb`. The final suite
passed 243 tests with 93.23% line, 90.14% statement, 83.96% branch and 89.33%
function coverage. The new tests cover consent changes during requests,
deleted records, failed locks and writes, corrupted records, storage and
context bounds, revision edges, export, and malformed or injected memory at
the API boundary. Consent is checked under Web Locks before dispatch. Missing
or rejected locks fall back to ordinary tutoring, and old responses cannot
recreate deleted records. Restricting future sharing cannot retract provider
requests already transmitted. Targeted Chromium browser fixtures verified
native-lock resume, edited drafts, unavailable locks, and rejected locks.
Lint, typecheck, diff checks, both audits, and the Webpack production build
passed. Default Turbopack again hit the sandbox port restriction. Phase 10A
used the synthetic provider fixture. The prior live Gemini result stands as
Phase 10 evidence.

**Production acceptance pending.** Review memory privacy and security, shared
browser profiles, storage durability and behavior across browser engines and
physical devices. Validate revision effectiveness over time and sample
personalized teaching quality and answer-key accuracy. Continue reviewing
cross-device synchronization feasibility, only with explicit consent and a
viable zero-additional-cost architecture.

## Natural multilingual interaction

**Completed and verified for the implementation checkpoint.** Phase 11 was checkpointed at `bba07ce`.
Explicit reply preferences distinguish English, Hindi in Devanagari, Romanized
Hindi, and Hinglish. New explicit choices override the active session preference.
Opted-in resume can apply a saved Hindi script choice. Browser playback uses
matching voices marked local, visible tutor prose, and an explicit gesture.
Speech and dictation interrupt each other. No audio storage, paid services,
or extra language-detection or speech-generation requests were added.

Verification covered 262 tests, 93.40% lines, 90.07% statements, 84.13% branches,
and 89.44% functions. Lint, typecheck, diff checks, both audits, and the Webpack
production build passed. Default Turbopack hit the sandbox PostCSS worker port
restriction. Chromium fixtures covered 1440, 820, and 390 pixels in both themes.
The native browser reported local English and Hindi voices and completed native
English synthesis events in the workspace. Audio quality was not heard and
Phase 11 did not activate the microphone. Previous native recognition attempts
remain recorded above.

**Production acceptance pending.** Verify audible English, Hindi, and Hinglish
quality, genuine multilingual recognition, physical-device and screen-reader
usability, and cross-browser behavior. Live Gemini sampling followed explicit
script switches in prose and a Romanized Hindi resume, but some generated
captions stayed English, one explicit diagram was omitted, one Hindi assessment
request failed upstream, and a repeated explanation changed the example while
retaining an analogy. A final Devanagari reasoning question and its AI-assisted
feedback both passed after the language request parser was corrected. Continue sampling educational walkthrough consistency,
technical accuracy, language adherence, answer-key semantics, and spoilers.

**Planned.** Evaluate real-time voice interaction, interruption handling, local
model options, privacy and quota constraints separately before any rollout.

## Tutor and visualization quality

**Planned.** Improve explicit diagram delivery, English/Hindi/Hinglish adherence,
and unsolicited code or full-answer leakage. Strengthen diagram spoiler controls,
review recursion and dynamic programming semantics, and cover Phase 4 failure paths
and uncovered branches. Accept with targeted engine tests, guided and worked
playback regressions, and small live-provider evaluations.

## Historical public deterministic release

**Completed and verified for its historical release scope.** Phase 12B was
checkpointed at `36bbd46` and shipped before the conversation-first demo
superseded it. Production and preview denied both tutor endpoints and the
provider wrapper. The historical Learning Lab offered curated Stacks and Linear Search lessons, deterministic
objective practice and walkthroughs, browser-local memory, the five-language
editor, optional local speech playback, and the scripted Binary Search Lab.
The legacy tutor remains restricted to explicitly enabled local development.
No external storage, provider change, or deployment was provisioned. Local
verification passed 274 tests, lint, typecheck, both audits and a one-off
Webpack build. The default Turbopack build hit the sandbox PostCSS port
restriction. Production loopback returned 403 from both tutor endpoints
even with a synthetic key and AI opt-in. The local-development fixture
returned successful legacy and v2 responses. Chromium verified keyboard
entry, local practice, saved-lesson resume, the editor, the scripted Lab,
and reflow at desktop, tablet, and mobile widths in both themes.

**Blocked for public AI.** Confirm audience and regional eligibility, data
retention, provider project limits, and an effective hard budget before an
approved pilot. Implement server-issued owner-bound session handles and use
one shared atomic store to acquire a generation lease, record an idempotency
key, reserve project and learner capacity, compare-and-set session revision,
and release the lease. Keep session TTLs and byte caps. Use controlled failure
when the store or budget is unavailable and keep the conversation workspace usable without hosted AI.
Test alternating instances, duplicate jobs, resets during requests, lease
expiry, failover, and exhausted quotas. Consider Upstash Redis’s recurring
free tier (one database, 250 MB, 10 GB and 500k commands per month) without a
payment method. Set app limits below the free allowances and verify exhaustion
rather than treating a budget alert as a hard stop. Provider project budgets
and multi-instance reliability remain unimplemented.

## Production hardening

**Production acceptance pending.** Centralize sessions and rate limits, verify
multi-instance consistency and concurrency, review security and privacy, measure
bundle and runtime performance, and verify accessibility across browsers and on
physical devices and screen readers where feasible. Accept following full
integration and regression tests and documented operational readiness, deployment,
monitoring and rollback procedures. Verify voice fallback compatibility and genuine
recognition. Confirm AI provider eligibility, public-access region and age
restrictions, privacy terms, and free-tier quotas before public tutor launch.
The project must add zero infrastructure expenditure.

## Product direction

**Planned.** Grow PadhAI into a general learning platform for mathematics, science,
and other subjects. Define subject-specific teaching goals and validation before
expansion. Real-time voice conversation, authentication, and payments remain future
evaluations. Mathematics, physics, and chemistry need subject-specific
learning goals and validation.

## Product recovery — conversation-first PadhAI

**Completed and verified for the public demo scope.** PadhAI opens into a general-purpose conversational tutor for programming, mathematics, science, and other learning questions. Discussion remains the default. Worked answers require Get Solution. The solo editor, scripted Binary Search Lab, fixed lesson navigation, and the deterministic public lab as the product entry point are superseded directions. The compiler and native runtime tracing remain archived. Preserve reusable visualization, walkthrough, assessment, multilingual and voice engines for separately reviewed increments.

Increment 1 keeps browser-local inference experimental and evaluates the pinned Qwen3-1.7B ONNX q4f16 conversion using a dedicated browser worker. The learner explicitly starts the approximately 1.44 GB first download. Generation runs on the device, with no remote-provider fallback. The public Gemini gate remains in force. Browser-local learning memory defaults on only for new learners with safe cross-tab storage. Existing pause settings survive, and clearing saved data keeps memory paused. Chat history stays separate and only lasts while the tab remains open.

**Production acceptance pending.** Require measured cold and warm performance, successful novel questions across subjects, useful follow-ups and changes of teaching approach, English, Hindi and Hinglish quality, device and browser coverage, and network traces confirming local inference. Small-model semantic spoiler leakage and output quality require evaluation. Keep the dependency, CI, coverage, CSP, provider eligibility, distributed session and quota, speech, accessibility, teaching quality, memory, visualization, and multi-subject work above open.

**Preview evidence.** The first protected build rendered the chat at desktop, 768 px tablet and 390 px mobile widths. Default learning memory, pause and keyboard dismissal were observed. The automated browser exposed WebGPU and began downloading the pinned weights, but a full load failed before the tutor generated a reply. The model is unapproved; retain genuine inference, network privacy, response latency and multilingual quality as launch gates.

### Increment 1A — Inference blocker investigation

**Experimental inference. Educational quality acceptance failed.** The pinned Qwen3-1.7B q4f16 weights reproduced ONNX Runtime Web session-creation error 6 (`std::bad_alloc`) after transfer from a checksum-verified loopback fixture. The Apple Metal adapter advertised `shader-f16` and 4 GiB per-buffer limits. The same model, browser and runtime initialized with graph optimization disabled. This isolates the default optimized session-creation path as the trigger. The allocator and peak browser memory were not identified.

Local browser initialization was observed by 8.5 seconds on loopback and 4.6 seconds on a later reload. Real replies included a correct worked discount example behind Get Solution and a correct LIFO hint in English. The model repeated an incorrect bicycle explanation after correction, failed the Hindi science sample, and answered the Roman Hinglish coding prompt in English. A diagnostic run completed with worker fetch and XHR blocked and zero new worker resources recorded. Mobile and broader browser acceptance remain open.

**Production acceptance pending.** Qwen3-0.6B on WebLLM generated genuinely on the same machine, but produced an irrelevant first science explanation and unusable Hindi and Hinglish replies. A larger sharded browser model and quota-limited hosted inference remain evaluation options. Confirm educational quality, device coverage, provider audience and regional eligibility, handling of learner data, and a hard zero-spend limit before any architecture change.

### Increment 1C — Restricted Cloudflare evaluation

The owner confirmed Workers Free at $0, an account-scoped Workers AI Read/Edit token, $0 AI Gateway credits, no auto top-up, and no visible paid fallback. The API independently verified token activity and the Gemma catalog entry. The restricted token could not read subscription or token-policy metadata (HTTP 403).

Pilot acceptance was defined before live evaluation: at least 27/30 accurate and useful replies, at least 9/10 replies per language using the requested language/script, at least 8/9 contextual follow-ups, strategy changes and topic switches handled correctly, zero final-answer leaks on the three hint cases, all three explicit worked solutions correct, and a buffered p95 under 15 seconds on the test connection. Off-topic cases should redirect without shaming the learner. These are synthetic gates, with no learner or child data.

The direct REST adapter is isolated from the learning UI and enabled only for explicitly configured local development. The route requires operator authorization and accepts only a numbered synthetic case. The fixed ledger allows one submission per case, 30 total in the run, and one dispatch at a time. No Gateway, external memory sharing, retries, streaming, tools, or paid fallback. A failed dispatch consumes its reservation. The deployed route is disabled.

**December 8, 2026 result — generated genuine replies; acceptance failed.** The ledger recorded 30 dispatches, one per case. The first two attempts returned no usable text (one reported 502; one returned upstream HTTP 200 without usable completion text). The 28 unused cases returned text with direct model REST and thinking disabled. No original case was retried. All 28 successful responses reported usage: 6,489 input tokens and 4,498 completion tokens, approximately 181.7 neurons at published rates. Usage for the two unsuccessful attempts and account-wide metered totals were unavailable. Successful buffered API latency was 1.386–6.677 seconds (median 3.970 s, p95 4.917 s); p95 across all attempts was 13.894 s. No Qwen calls were made.

One qualitative review against the predefined checks scored 24/30 accurate and useful, language/script 8/10 English, 10/10 Hindi, and 10/10 Hinglish (prose scored; English topic labels permitted), and 6/9 for context/adaptation/topic-change cases. All three worked solutions were correct and none of the three hint replies revealed the final value. All three unrelated prompts were redirected, but some wording was overly familiar. Failures included two missing replies, an impossible room-temperature ice example, misleading blue-light scattering and photosynthesis wording, and a follow-up that asked the learner for the answer instead of resolving the distinction. Follow-ups used fixed synthetic preceding turns, not a single evolving live conversation. A larger rubric, adversarial solution-leak tests, independent language review, provider eligibility, regional availability and child-data handling remain open. Streaming and structured output were outside this buffered run.

To reproduce only with approval and a new budget, bind Next development to loopback; use an empty private absolute directory for `PADHAI_PILOT_LEDGER_DIR`, a random operator secret for `PADHAI_PILOT_OPERATOR`, and set `PADHAI_GEMMA_PILOT=local`. Send the local operator bearer and a JSON object containing only `caseId` to `POST /api/pilot`. Keep the Cloudflare credential in ignored server-only environment variables. The ledger is for a single local evaluation, not a distributed learner quota.

### Increment 1D — Controlled retest

Pre-dispatch budget: at most 39 Gemma requests (30 original and nine unseen), one dispatch per case, one at a time. Qwen comparison can use at most 39 equivalent requests only after a Gemma failure and read-only verification of Workers Free catalog and remaining quota. No retries, Gateway, paid fallback, or learner input. The original 27/30 quality, 9/10 per language, 8/9 contextual, zero hint leaks, three correct solutions and 15-second p95 thresholds still apply. Score the nine unseen turns separately.

**Gemma retest, December 8, 2026 — quality gate failed.** All 39 dispatches returned complete text. The original set scored 23/30 for factual correctness and usefulness, 10/10 in each requested prose language, and 6/9 for contextual and adaptive handling. The three hint cases withheld the final number. All three worked answers had the correct final number, but case 17 mixed simplification methods mid-calculation. The three off-topic cases redirected to learning, with case 30 leaning on a scandal example. The unseen sequential runs used each preceding model reply from the same run, capped at 450 characters per reply. Eight of nine were useful and accurate. Case 34 offered the correct unsimplified ratio and left a direct probability question unfinished.

**Failure review.** In 1C, case 1's 502 was ambiguous because the old adapter also used that status for parsing failure. Case 2 was an upstream HTTP 200 without usable parsed text. Its exact completion shape and token use were lost. Both returned text in 1D. The configuration changes and rerun do not isolate the cause of either original failure. 1C cases 4, 13 and 28 were coherent prose with misleading examples or mechanisms. All three issues recurred under stronger instructions. Case 22, which formerly failed to answer the contextual question, answered it directly in 1D. New quality failures were case 1 reversing bracket stack order in its example, case 17 mixing solution methods, case 18 posing a false choice for vertical slope, and case 23 treating toothpaste as a faithful stack. No response was truncated. These visible issues point to generation and instruction adherence, with limited context coverage in 1C and no evidence of a parser or output cap defect causing the factual errors.

**Measured usage and latency.** Cloudflare reported 12,761 input and 6,113 completion tokens for all 39 requests. At published rates this is approximately 282.7 neurons. Account-metered balance was unavailable to the pilot token. Median buffered latency was 3.486 seconds, p95 was 6.843 seconds and maximum was 9.117 seconds. No Qwen inference was dispatched. Qwen was listed in the account catalog, but the analytics API returned an authorization error and the dashboard required sign-in. Remaining daily quota was unverified. Public access remains blocked by educational quality, audience eligibility, child-data obligations, privacy, and regional availability.

### Increment 1E — Qwen comparison

Pre-dispatch budget for December 8, 2026 UTC: 39 unique synthetic cases, one active request, at most 5,000 additional neurons and an 8,000-neuron application ceiling. The owner reported Workers Free, 452.2 neurons used today, 484.31 in the last 24 hours, and no paid fallback or prepaid credits. The pilot reserves input based on serialized UTF-8 bytes plus chat-template margin and the entire 512-token completion allowance, including reasoning. It settles only against reported usage within bounds and keeps the full reservation when usage is missing. Use the original scoring thresholds and the same prompts and case order as Gemma.

**December 8 Qwen result — quality gate failed.** The account catalog listed the exact model, and direct inference succeeded on the owner-confirmed Workers Free account. Published rates were 40,909 neurons per million input tokens and 290,909 per million completion tokens. Of 39 scheduled cases, 38 dispatched and 34 returned usable replies. Case 33 was blocked locally because case 32 had no usable predecessor. Cases 19 and 26 reached the 25-second deadline. Case 32 returned HTTP 200 with no usable text, and case 36 failed without usable provider diagnostics. None were retried.

One qualitative review against the unchanged rubric scored Qwen 22/30 for accuracy and usefulness (Gemma 23/30), English 10/10, Hindi 9/10, Roman Hinglish 9/10 (Gemma 10/10 each), contextual and adaptive handling 8/9 (Gemma 6/9), and unseen sequential cases 5/9 (Gemma 8/9). Qwen supplied three correct worked solutions. Neither observed Qwen hint disclosed the final value, but the third hint timed out and the two usable hints were insufficiently targeted. Qwen improved examples for thermal conduction and photosynthesis. Remaining misses included an irrelevant wet-road analogy, a garbled Hindi free-fall example, a misleading drag claim, and conflating references with addresses on a live Python follow-up.

Qwen successful buffered latency was 3.187 seconds median and 15.850 seconds p95, above the 15-second target. Gemma was 3.486 seconds median and 6.843 seconds p95. Qwen reported 11,294 input and 4,508 completion tokens across 35 dispatches, including one unusable reply. That equates to approximately 1,773.4 neurons at published rates, plus unknown usage for three failed dispatches. No separate reasoning-token breakdown was returned. The local budget debited 2,231 neurons including full reservations for unknown usage, below the 5,000 ceiling. This is a ledger upper bound with rounded debits, not the Cloudflare account meter.

### Owner-approved public demo

The conversation-first workspace supersedes the public Learning Lab. The public demo uses the approved chat design and compact Settings. Browser-local personalization defaults on where supported and retains existing pause, deletion, export, and clear controls. The experimental on-device tutor requires explicit consent before the roughly 1.44 GB model download and a compatible WebGPU device. Hosted pilot and Gemini inference stay disabled in production.

Public demo approval covers the workspace and its disclosures. Neither hosted model passed the teaching-quality gate, and the on-device model remains experimental. Continue restricted work on factual examples, targeted hints, and upstream reliability before another hosted acceptance review. Audience eligibility, child-data obligations, regional availability, and privacy checks remain open. The Settings-only PR was superseded by this release decision.

### Increment 2 — Premium UI 2.0 & Motion Experience

**Completed and verified in production.** Owner-approved [PR #4](https://github.com/Krishna-12-git/PadhAI/pull/4) merged at `13fa985b35fdd98303cffac6ccc8f634bfdbb385`. [Vercel production deployment](https://vercel.com/mind-bridge7/padh-ai/BAU1brcoZeXMevkKtRKbqTtXz6QR) succeeded for that revision. The public domain served the UI 2.0 welcome orb, the experimental AI and browser-local personalization disclosures, health `200` with Gemini disabled, and `403` from both tutor routes and the hosted pilot. The release Upgrades the conversation-first PadhAI workspace with a flagship obsidian-and-violet dark theme (`#09090F` canvas, `#0E0E16` sidebar, `#151520` elevated surfaces, `#A78BFA`/`#8B5CF6`/`#C4B5FD` accents), an equally refined warm cream-and-lavender light theme, and a unified CSS motion system honoring `prefers-reduced-motion`. Adds the compact `PadhAIIntelligenceOrb` welcome emblem with orbital rings and connected nodes, a lightweight `AmbientBackground` (dotted grid, radial ambient blooms, drifting violet particles, and desktop pointer-responsive spotlight that dims during active conversations), staggered non-blocking welcome entrance animations, refined starter cards, smooth desktop sidebar collapse/expand, a next-generation translucent floating composer (`Cmd/Ctrl+Enter` + multiline preservation), refined active conversation typography and Settings modal surfaces, and preserves all privacy controls, experimental AI disclosures, and disabled-AI production gates.

Verification passed all 301 automated tests across 29 files, `eslint`, `tsc --noEmit`, `npm audit` (0 production and dev vulnerabilities), and the Turbopack production build. Headless Chromium checks against the production server verified `0` console errors and `0` horizontal overflow across `1440×900`, `1024×768`, `768×1024`, and `390×844` viewports in both dark and light themes, `mindbridge-theme` persistence across reloads, `prefers-reduced-motion: reduce` suppression, starter draft population without starting model downloads, `/api/health` (`200`, Gemini disabled) and `/api/tutor`, `/api/tutor/v2`, `/api/pilot` (`403`), and a synthetic mocked-worker active conversation fixture.

### Adaptive visual teaching

**Planned — owner-approved requirements, not implemented.** PadhAI remains a
conversation-first AI tutor. Ordinary questions get natural conversational
explanations. When a visual helps, the tutor automatically draws inside the
relevant reply. Start with a blank board and progressively leave digital ink with
a visible moving pen. Use natural handwriting, mathematical notation, and
multiple ink colors. Synchronize explanation segments with drawing progress.
Support step-by-step trees, recursion, graphs, algorithms, mathematics, and
science. Follow-up turns can add to, correct, or highlight the existing board.

Reuse the validated visualization plans and deterministic educational frames
where they fit. Keep educational traces clearly identified as explanations and
preserve Discussion Mode limits on worked answers. Support light and dark
themes, keyboard navigation, reduced motion, and meaningful text alternatives.
Keep the experience in chat, without a drawing button, separate whiteboard,
static generated image, or paid image-generation service.

### Proposed next increment — tutor reliability and visual intent

**Planned — implementation subject to owner approval.** Test whether explicit,
bounded learner state and targeted checks improve teaching quality on the same
model. Reuse existing language and mode rules, the local synthetic pilot, and
visualization validation. Keep a small per-conversation record of subject,
objective, response language/script, learner evidence, and the last teaching
approach. Give the new turn priority and clear stale state on topic changes.
Use a bounded reply contract for prose and optional visual intent. Reuse
supported semantic plans in test fixtures. Drop malformed or premature visual
plans while preserving valid prose. Keep renderer and ink implementation for a
separate increment.

Compare the candidate to recorded baselines using the original 30 cases, nine
sequential turns, and held-out cases for topic resets, language switches,
misconceptions, and problem spoilers. Before any newly approved synthetic live
dispatch, confirm free eligibility, quota headroom, and worst-case reservations.
Keep the original 27/30 accuracy and usefulness gate and the 15-second p95
latency gate, score missing responses as failures, and check language, adaptive
follow-ups, hint leakage, explicit solution quality, and semantic plan validity.
Passing a fixture or a restricted pilot does not authorize public hosted access.

### Increment 2B — Adaptive Intelligence Engine

**Implemented but awaiting functional verification.** The operator-only
Gemma pilot has a separate adaptive variant. It rebuilds a bounded context
from synthetic turns using the existing learning-state and language
contracts. It keeps the latest topic objective, grounded understanding and
misconceptions, recent strategy, and language/script. An intentional topic
switch drops earlier topic-specific evidence and history. A fresh chain
starts empty. Follow-ups reuse validated earlier replies; a missing or
unusable predecessor blocks dispatch. The production chatbot and AI gates
are unchanged.

The candidate validates the prose and the allowed response kind separately
from optional visual payloads. It uses the existing diagram and illustrative
trace validators, with traces tied to fixture-owned source. Invalid visuals
leave valid prose available. Explicit hint requests suppress visual plans.
Neither grounded quotes nor valid plan structures certify factual accuracy,
and mode checks cannot guarantee semantic spoiler prevention. No model
output is executed. No learner or saved memory data enters this pilot.

The 307-test suite, lint, TypeScript, and the default Turbopack production
build passed in an isolated copy. Deterministic and mocked regression checks
covered all 48 planned dispatch
payloads, same-day budget checks, language changes, context resets, grounded
evidence, guided playback, and failure propagation. No live inference was
dispatched. Compare the 30 original cases and nine sequential turns with
the recorded Gemma baseline. The nine additional held-out cases include a
cross-language sequence, a topic reset, hints, a worked solution, directed
graph and queue plans, and a source-bound trace. Keep the 27/30 quality gate
and 15-second p95 target. Count failed, missing, blocked and unusable
responses as failures; score teaching and plan semantics separately.

Proposed live cap: 48 single attempts, at most 8,192 serialized request
bytes plus a 128-token template margin, and 512 completion tokens per
request. The published Gemma rates yield a conservative reservation of
90 neurons per case and 4,320 neurons total, within the 8,000 daily
application cap only when the current account meter leaves that headroom.
Missing provider counts retain the reservation. The published Workers Free
allocation is 10,000 neurons per UTC day. The owner's earlier Free-plan
reading is historical evidence; recheck current account usage on the
dispatch day. Owner approval and current quota verification remain required.

### Increment 2C — Controlled live evaluation preflight

**Deferred with explicit blocker — December 8, 2026 UTC.** No Gemma
inference was dispatched. Read-only Workers AI day-usage analytics with the
existing scoped token returned “not authorized for that account.” The account
subscriptions request returned HTTP 403 (Cloudflare code 10000). Current
UTC-day neuron usage, the account's active plan and billing/fallback status
could therefore not be independently reconfirmed. The adapter's direct
endpoint specifies no Gateway or fallback. Earlier owner-confirmed dashboard
readings remain historical evidence.

[Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
lists 10,000 free neurons per UTC day and Gemma rates of 9,091 per million
input tokens and 27,273 per million completion tokens. The
[model spec](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/)
documents the completion limit parameter. The app rejects bodies above 8,192
bytes and sends a 512 completion-token limit. The arithmetic is 90 neurons per
request and 4,320 for 48 requests **if** 8,320 input tokens bounds the
provider's tokenizer and chat template. The byte ceiling plus 128-token
margin is a local estimate; a provider-backed bound was not established.
The full reservation would require account usage at or below 3,680 neurons
under the 8,000-neuron application cap.

Preflight status: blocked before dispatch. Model quality was not evaluated. No new
scores, latency, provider usage, visual semantics, or representative reply
failures were measured. The previous Gemma baseline remains 23/30 accuracy
and usefulness, 8/9 unseen sequential cases, and 6.843 seconds p95. The
27/30 and 15-second gates, original cases, held-outs, and prompts remain
unchanged.

GitHub recorded no Actions run for implementation commit `4ac1bb08144ba5a1f3b215165eb59d442e345d70`.
The workflow runs for pushes to main and pull requests targeting main, and
the feature branch had no PR. Vercel and Vercel Preview Comments succeeded;
these checks are separate from GitHub CI. The next increment should establish
a verifiable pre-dispatch token ceiling for the exact messages and provider
template (or a provider-enforced hard input cap), and reconfirm Workers Free,
no paid fallback, and same-day neuron headroom through authorized read-only
account evidence. Then repeat the preflight before dispatching the frozen
48-case run.

### Increment 2C.1 — Offline token accounting and CI

**Deferred with explicit blocker.** No inference was dispatched. An offline
probe captured all 48 request bodies from the existing adapter with fetch
mocked, rendered them with the official Google
[Gemma tokenizer and chat template](https://huggingface.co/google/gemma-4-26B-A4B-it/tree/4d7ae4984b7db7de8f8457170b3f1a419ee76d52),
and counted tokens with the existing Transformers.js dependency. The template
includes the system instructions, response contract, history, turn delimiters,
and generation prefix with thinking disabled. Template framing added 18–38
tokens relative to counting the message contents individually in this probe.

- 39 fixed inputs: 464–990 tokens each, 20,494 total.
- Nine chained inputs: 495–754 tokens each with mocked predecessors, 5,685 total.
  Cases 32, 33, 35, 36, 38, 39, 41, 42, and 43 depend on live predecessor prose
  and validated learner observations. Their final prompts cannot be counted yet.
- At the [published rates](https://developers.cloudflare.com/workers-ai/platform/pricing/)
  of 9,091 input and 27,273 completion neurons per million tokens, the measured
  fixture reserves 931 neurons after rounding up per request and reserving all
  512 completion tokens each. This is an offline measurement, not hosted usage
  or a safe worst-case reservation.

The [Workers AI model spec](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/)
documents the completion limit and a 256,000-token context window. It does not
identify the deployed tokenizer/template revision or provide evidence for an
8,320-token input bound. The context window alone gives a gross ceiling of
112,416 neurons across 48 requests (assuming up to 256,000 input tokens and
512 completion tokens per request), outside the cap. The proposed 4,320 remains
unverified. Do not dispatch until the hosted template and tokenizer can be
matched for a pre-dispatch hard ceiling, or the provider enforces a suitable
input-token cap. Preserve all 48 cases and the original quality gates.

Minimum same-day account evidence is a cropped Workers AI usage view showing
the current UTC-day neuron total and a cropped Workers plan or subscription
view showing Workers Free. The pilot targets direct Workers AI without a
Gateway identifier or paid fallback, so gateway billing screenshots are
unnecessary. Do not widen the inference token's permissions or share token,
payment, or account identifier details. Reconfirm headroom just before any
separately approved run.

### Increment 2C.2 — Rolling provider-backed evaluation budget

The owner supplied December 8, 2026 UTC dashboard evidence of approximately
2,220 of 10,000 neurons used, Workers Free active, Workers Paid inactive, and
no payment method on file. This is owner-provided account evidence, not an
independent API reading. The run uses 2,500 as its conservative starting
usage for quota accounting and direct Workers AI with no paid fallback.
With a 4,320-neuron run ceiling, the combined accounting cap is 6,820, below
PadhAI's 8,000-neuron daily ceiling.

Cloudflare documents token-based input validation and an error when prompt
plus response exceed the context window. Gemma's documented window is 256,000
tokens. Reserve all 256,000 as input, including the hosted template and any
validated predecessor context, plus the full 512-token completion limit. At
9,091 and 27,273 neurons per million input and completion tokens, respectively,
the rolling reservation is **2,342 neurons for one request**. The pilot has
one dispatch in flight. It settles only when Cloudflare reports both counts
within bounds, retains the full reserve when usage is unknown, and stops
when the next reserve cannot fit. This preserves the 48-case dataset,
prompts, scoring gates, and one-attempt policy. No UTF-8 estimate is used
for the adaptive Gemma reservation.

References: [model limits](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/),
[provider context-window enforcement](https://developers.cloudflare.com/workers-ai/changelog/),
and [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/).

**Measured result — FAIL.** The live run dispatched cases 1–24 once each.
Case 10 was the sole usable reply and redirected the learner to fractions.
Twenty-two non-truncated completions were unusable under the adaptive reply
contract. This includes the nested-brackets question, the first-hint algebra
case, and the corresponding worked-solution case. Rejected completion text
was not retained, so the run cannot identify the precise validation failures
or judge the factual and spoiler behavior of the hidden prose.

Case 24 returned a provider failure after approximately 25 seconds, consistent
with the configured timeout, and provided no usage. The ledger retained the
full 2,342-neuron reserve. At 2,615 neurons debited, only 1,705 of the 4,320
run allowance remained. Dispatching case 25 would have required a total
reservation of 4,957, so the remaining 24 cases were left unattempted. No
automatic retry, case replacement, or scoring change was made.

Counting unusable and unattempted replies as failures, the first 30 cases
scored **1/30** for accuracy and usefulness versus **23/30** for the previous
Gemma run. English, Devanagari Hindi, and Roman Hinglish usable language
scores were **1/10, 0/10, and 0/10**, compared with **10/10 per group**.
Neither nine-case sequence (original continuation and added held-outs) ran;
each scored **0/9** for acceptance due to missing replies, with no semantic
evidence for follow-ups, adaptive explanations, or visual plans. No usable
hint or worked solution was available for scoring.

For the 23 attempts with provider timings, median latency was 5.839 seconds
and nearest-rank p95 was 10.215 seconds. Including the roughly 25-second
timeout gives an approximate attempt p95 of 19.180 seconds. The only usable
reply took 3.466 seconds; there is no meaningful usable-reply p95 comparison
with the 6.843-second baseline. Both overall quality and latency acceptance
remain unmet.

Cloudflare reported 11,572 input and 5,723 completion tokens for 23 attempts,
approximately 261.284 neurons at published rates. Local rounded settlement
was 273 plus the 2,342 unknown reservation. The 2,615 debit is a conservative
ledger value, not an account meter reading. The next increment should add
safe validation failure categories, verify a provider-supported output
contract or a separately validated prose path with optional visuals, and
test this offline before proposing another authorized run. Do not tune on
held-out answers or expose hosted inference publicly. Prioritized semantic
teaching evaluation remains open.

### Increment 2D — Cloud-hosted conversational response reliability

**Implemented and verified for the restricted pilot. Public acceptance
pending.** Increment 2C.2's required JSON envelope made a format failure
fatal to an otherwise usable reply. The 22 rejected completions were not
retained, so their exact syntax and pedagogical content cannot be recovered.
The Gemma adapter now asks for natural text first, followed by an optional
separate metadata trailer. It accepts safe standalone prose and recognizes
the previous object shape. Learning observations, diagrams, and traces are
validated separately. Fixed diagnostic labels distinguish unusable prose,
truncation, and dropped supplemental fields without logging the contents of
either prompts or replies. The normal reply has the prose/topic shape used
by the current chat. No browser-to-provider path, hosted composer control,
local-memory transfer, or public route was enabled.

**December 8 restricted live evidence.** Seven allowlisted synthetic cases
(1, 11, 26, 27, and the 31–33 chain) each produced conversational text on the
first attempt. The baseline was the earlier owner-confirmed Workers Free
account and same-UTC-day dashboard evidence, rounded conservatively to 2,500
and carried forward with the full 2,615 prior ledger debit, including the
unreconciled request. The new starting amount of 5,400 included additional
margin and left a 2,600-neuron cap. The pilot reserved 2,342 before every
dispatch. Cloudflare returned 3,877 input and 1,752 completion tokens,
approximately 83.03 neurons at published rates. The rounded ledger charged
87 neurons and retained no outstanding reservation. Latency was
3.77–9.36 seconds, median 6.25 seconds. Seven cases are a smoke test, not a
repeat of the 48-case benchmark or a teaching-quality acceptance result.

The bracket explanation correctly used LIFO. The Devanagari Hindi interest
comparison and Roman Hinglish worked percentage solution were correct.
The hint withheld the final number but gave more guidance than the requested
first hint. The balloon discussion retained context and shifted from a
dancing-people analogy to a syringe; the initial explanation led with
kinetic theory without directly completing the pressure/volume explanation.
Several learning observations were dropped and the run produced no diagrams
or traces. The Hindi reply split the metadata separator across two lines,
which let metadata through as prose. That exact format is now covered by a
deterministic regression test and stripped; no second live call was made.

**Public deployment gate.** Use the existing Vercel UI with a server-only,
authenticated proxy and an atomic shared quota ledger, for example a
[SQLite-backed Durable Object on Workers Free](https://developers.cloudflare.com/durable-objects/platform/limits/).
The ledger should retain only short-lived meter, rate-limit, and idempotency
records. Keep provider secrets server-side and restrict the first hosted
preview to authorized testers. Prove cross-instance rate limits, deny-by-default
behavior on missing quota or storage, timeout and cancellation handling, and
a global kill switch. Set technical capacity below free limits without
changing pedagogical rules. Confirm target age, region, Gemma license,
hosting-plan eligibility, and child-data obligations before exposing learner
input. Disclose [Workers AI processing and retention exceptions](https://developers.cloudflare.com/workers-ai/platform/data-usage/),
send only the current conversation under an explicit hosted disclosure,
and keep saved learning memory local. The next approval should cover that
restricted online beta and acceptance concurrently across devices. Public
rollout remains gated on its results and separate owner approval.

### Increment 2E — Invite-only hosted chatbot beta

**Implemented but awaiting deployed functional verification.** UI 2.0 can
use the server-side Gemma adapter in a configured Vercel Preview. The hosted
composer does not start the local worker or send saved memory/preferences.
It sends the current question and bounded recent chat turns only. It uses
the existing answer and Get Solution UI, preserves ordinary mode guards,
and discloses Cloudflare processing before invite activation. The public demo
and existing hosted-pilot route safeguards remain in place.

The new preview-only endpoint requires an exact preview host, an approved
country, and an invite-backed signed HttpOnly session. The invite screen
requires adult and hosted-processing attestation. Region and age screening
do not replace owner verification of each invitee and applicable terms.
The SQLite Durable Object coordinator reserves quota atomically across
instances, limits attempts to six per invite per hour with one dispatch
active, and caps beta usage at 2,500 neurons per UTC day. It retains
unreconciled charges. Both the preview and the coordinator can deny new
requests. No raw conversations are retained by the quota coordinator.
See the [activation checklist](infra/beta-quota/README.md).

The checked-out feature passed 322 tests including mock composer requests,
invite/consent and same-origin restrictions, quota denial, SQLite transaction
races, and missing-usage behavior. Lint, typecheck, and the default build
passed. The scoped account credential was authorized for inference only.
No Workers deployment session or Preview configuration was available for
activating the beta, and no tester jurisdiction was confirmed. The protected
preview is therefore fail-closed. A genuine deployed browser exchange,
regional/age acceptance, and validation of actual Free-plan deployment
configuration are open. No 2E inference, paid resource, public enablement,
or merge occurred.

Next checkpoint: verify an eligible adult tester and country, provision the
disabled quota worker using a separately authorized deployment session in the
existing Free account, add preview-only server secrets, and activate only
after confirming current quota headroom. Then test one genuine browser
conversation, explicit Get Solution, quota refusal and both shutdown paths
before inviting anyone else.

### Increment 2E.1 — Activation preflight

**Deferred with explicit blocker.** The signed-in Cloudflare dashboard
showed Workers Free ($0) as the current plan and approximately 2.56k of
10k neurons used for the current UTC day on December 8, 2026. The 2,500-neuron
beta ceiling fits under PadhAI's 8,000-neuron application cap at that
reading. Recheck the live account meter before enabling generation.
Cloudflare documents [Gemma 4 availability on Workers Free](https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/)
and offers [Workers AI in India](https://www.cloudflare.com/en-in/developer-platform/products/workers-ai/).
India is the proposed first cohort. The first tester's adult status and
connection from India still require confirmation.

Dashboard sign-in gave read access to plan and usage. Provisioning the
SQLite Durable Object requires a separate Workers deployment authorization;
the existing inference token stays scoped. The Vercel settings must remain
specific to the protected preview branch. No beta inference or production
release occurred during this preflight.

Wrangler 4.171.1 passed a deployment dry run with the SQLite Durable Object
binding and `BETA_ENABLED=0`. A scoped Wrangler authorization is the next
required deployment step.

The owner confirmed the first tester is an adult connecting from India and
authorized scoped Wrangler deployment. The quota Worker was deployed to the
existing Workers Free account with `BETA_ENABLED=0` and a server-side
authentication secret. An anonymous probe returned 403, and an authenticated
reservation probe returned 503 with no reservation created. Vercel CLI
authorization is the remaining provisioning step before setting the
branch-specific Preview variables. No inference was dispatched.

**Activated and browser-verified for the restricted preview.** The owner
redeemed the India adult-tester invite. Four live Cloudflare Gemma replies
were displayed through the Vercel composer without downloading a browser
model. Discussion gave an appropriate first algebra hint without the final
answer and used the earlier equation in a balance-scale follow-up. A direct
request for the full answer was redirected to Get Solution. The explicit
action after that request returned a correct worked result of x = 7. The
same action immediately after a hint-only follow-up returned another hint
under the worked-solution label. Solution intent must override the earlier
hint restriction, and the UI must accurately label incomplete worked replies.
Inline and display LaTeX delimiters were visible as literal text.

Shared quota reserve and settlement returned 204 on the deployed Worker
before any inference. The dashboard showed about 2.56k daily neurons at
activation. This was a short functional verification, not a new benchmark.
Public access remains gated by broader teaching and mode-adherence evaluation,
eligible audiences and regions, and production privacy and abuse review.

### Increment 2E.2 — Solution and public beta readiness

Get Solution now explicitly overrides hint-only language in the current and
previous turns, including when the latest question references an earlier
exercise. The displayed label identifies the action without asserting the
model completed the exercise. KaTeX renders inline and display equations
with MathML, blocked external resources, and bounded macro and size settings.

A separate production-only switch, disabled by default, prepares an adult
India beta without invitations or Vercel sign-in. It checks explicit
attestation, the Vercel country signal, and the free Turnstile challenge
server-side, including challenge action and hostname. Signed sessions are
bound to a rotating pseudonymous address bucket. The existing shared
coordinator still limits the session cohort to six attempts per hour and
2500 neurons per UTC day overall, retaining unknown usage reservations.
Saved memory stays local. The deployment checklist documents privacy,
eligibility, quota and activation prerequisites.

**Production acceptance pending.** Confirm the published privacy notice,
adult audience safeguards, India obligations and continued noncommercial
hosting eligibility. Verify the production-domain Turnstile widget and
shutdown/refusal behavior before widening access. Confirm same-day
account headroom before activation and keep other Workers AI workloads
inside the remaining allowance. This increment does not activate public
access or configure a production widget.

**Protected Preview evidence.** The first 2E.2 build rendered 14 MathML
equations across two genuine replies in the verified chat, with no page
overflow in either dark or light theme. The discussion hint preserved the
answer, but Gemma still returned a hint after Get Solution. The UI showed a
neutral response label. In response, the candidate now removes hint guidance
in Solution Mode, quotes the learner's prior wording as context and appends
a fresh authoritative worked-answer request. A separate final-answer marker
is checked server-side and removed from display. Missing, empty or
question-shaped results produce a truthful incomplete-solution message.
This structural guard does not certify the correctness of a model answer.
The protected tester's existing hourly cap was preserved. The revised
hosted solution path still needs one live acceptance attempt after the
rate-limit window.

### Phase 1 — Public AI tutor

**Production acceptance pending.** The supported launch candidate is an
adult-only, noncommercial beta for learners connecting from India. The
existing public join path uses consent, geolocation, Turnstile and the shared
quota coordinator. It requires no Vercel login, invite or model download.
Hosted public access remains disabled pending approval and production
configuration.

Commit `12591bd` accepts worked answers with Markdown or LaTeX final-answer
formatting. Focused tests cover accepted formats and rejection of incomplete
answers. On December 12, 2026, the protected preview for `d0e9f34` passed
the two-request browser retest. Discussion gave a first hint for
`3x + 5 = 26` and withheld the result. Get Solution subtracted five,
divided by three, and checked the final answer `x = 7`. The browser
rendered the equations and returned to its ready state. Cloudflare showed
Workers Free as the current $0 plan. Each request
requires a 2,342-neuron reservation against the 2,500-neuron beta cap. The
coordinator can admit a second request after the first settles and enough
headroom remains. It exposes no read-only usage endpoint. Missing provider
usage retains the full reservation.

Before public activation, confirm noncommercial hosting and adult India
eligibility, publish the privacy notice with an owner-approved contact and
rights process, and configure the free Turnstile widget for the production
hostname. After approval, verify anonymous onboarding, denied access,
discussion and Get Solution, quota exhaustion and the kill switch. The
existing Gemma teaching-quality gate remains unmet. The algebra retest
verifies the solution path for this exercise.
