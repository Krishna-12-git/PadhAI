# PadhAI development roadmap

Use one of these statuses for each item: Completed and verified, Implemented but awaiting functional verification, In progress, Deferred with explicit blocker, Planned, or Production acceptance pending.

Update this tracker at every checkpoint. Record the commit, evidence, known limits,
dependencies, and acceptance criteria. Interfaces, fixtures, and mocks count as
implementation evidence. Functional acceptance requires the real integration.

## Checkpoints

| Commit | Scope | Status and evidence |
| --- | --- | --- |
| `cd9222a` | v2 tutor and conversational workspace | Completed and verified. Discussion, bounded context, and explicit Get Solution have automated regression coverage. Semantic spoiler prevention and language consistency remain open. |
| `d986243` | Coding workspace | Completed and verified. Editor drafts, language loading and code-context isolation have regression coverage. |
| `07b0d90` | Secure execution integration | Implemented but awaiting functional verification. Mocked execution and unconfigured-worker behavior were verified. No genuine execution acceptance. |
| `50fbc89` | Educational visualization engine | Completed and verified for the checkpoint scope. 170 tests, 92.37% line coverage, desktop/tablet/mobile fixtures, and targeted live Gemini examples. Owner verified the default build. Model omissions, language drift, unsolicited code and semantic spoiler risks remain open. |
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
uncommitted on `feature/padhai-v2-active-learning`, based on `2418b44`.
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

**Planned.** Design persistent progress, personalized revision and spaced
repetition, learning history, and privacy controls before adding profiles or
storage. Continue evaluating question diversity, format coverage, difficulty
adaptation, and open-ended feedback across future subject areas.

## Tutor and visualization quality

**Planned.** Improve explicit diagram delivery, English/Hindi/Hinglish adherence,
and unsolicited code or full-answer leakage. Strengthen diagram spoiler controls,
review recursion and dynamic programming semantics, and cover Phase 4 failure paths
and uncovered branches. Accept with targeted engine tests, guided and worked
playback regressions, and small live-provider evaluations.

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
expansion. Voice output, real-time voice conversation, authentication, and payments
remain outside Phase 6 and can be evaluated independently.
