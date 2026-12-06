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
| Uncommitted, based on `50fbc89` | Phase 6 voice input | Implemented but awaiting functional verification. 181 tests, 92.33% line coverage, and mocked speech verified in desktop, tablet and mobile browser viewports. |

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

## Compiler infrastructure

**Deferred with explicit blocker.** There is no approved, configured, authenticated
private worker. Select a worker and review isolation, disabled networking, resource
and output limits (CPU, memory, processes, timeouts), compatible C, C++, Java,
Python, and JavaScript runtimes, costs, and production deployment requirements.
Accept after genuine execution across all five languages, multiline custom stdin,
compile and runtime errors, timeout and output limits, and verified result sharing
with the tutor. Support manual and predefined test cases in the future workflow.

## Advanced execution tracing

**Planned.** Depends on a verified worker and a language-specific tracing and
isolation design. Accept when genuine line observations, variables, call stacks,
recursion, and supported data structures can be inspected with step controls and
breakpoints where feasible. Label runtime observations separately from the scripted
Binary Search Lab and educational simulations.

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
monitoring and rollback procedures. Voice recognition availability and the
private execution worker need separate functional acceptance.

## Product direction

**Planned.** Grow PadhAI into a general learning platform for mathematics, science,
and other subjects. Define subject-specific teaching goals and validation before
expansion. Voice output, real-time voice conversation, authentication, and payments
remain outside Phase 6 and can be evaluated independently.
