# JARVIS Development Plan: CPU-First and Extensible

## Verified target environment

| Resource | Assessment |
| --- | --- |
| CPU | Intel Core i5-1135G7, 4 cores / 8 threads |
| Memory | 12 GB installed; available memory varies and must be checked before loading models |
| GPU | Intel Iris Xe integrated graphics; no dedicated AI VRAM assumption |
| Disk | Use user-approved storage; reserve at least 15 GB free for the MVP |
| Runtime | Node.js v24.15.0, Python 3.12.10, Git 2.53.0, Ollama client 0.40.19 |

## Hardware tiers

| Tier | Hardware | Capability boundary |
| --- | --- | --- |
| Lightweight | Current i5 laptop, CPU only | One on-demand 1B-3B quantized model, sequential agents, visible browser tasks, basic local voice |
| Balanced | 16-32 GB RAM and optional cloud or GPU | 3B-7B local models, deeper research, optional cloud vision/reasoning |
| Advanced | 32+ GB RAM and 12-24 GB dedicated GPU VRAM | Larger local models, local vision, faster speech, higher concurrency |

## Performance modes

| Mode | Rules |
| --- | --- |
| Eco | No persistent model; load a 1B model on demand; sequential tasks only; pause model during browser tasks |
| Standard | One quantized 1B-3B model; local STT/TTS on demand; resource thresholds enforced |
| Cloud-Assisted | Explicit opt-in; sends only approved task data to a configured provider for complex reasoning, research, or vision |

## Task register

| ID | Priority | Objective | Dependencies | Tier | Acceptance criteria |
| --- | --- | --- | --- | --- | --- |
| T01 | P0 | Runtime baseline and memory budget | — | L | Clean startup and documented memory ceiling |
| T02 | P0 | Threat model and permission matrix | T01 | L | Every privileged action is classified |
| T03 | P0 | Secure config and audit foundations | T01 | L | Secrets redacted; logs inspectable |
| T04 | P0 | Secure lightweight Electron shell | T01-T03 | L | Context isolation and sandboxing verified |
| T05 | P1 | Tray, compact mode, startup toggle | T04 | L | Background behavior is user-controlled |
| T06 | P0 | Typed least-privilege IPC | T04 | L | Renderer cannot call arbitrary OS actions |
| T07 | P2 | Windows installer pipeline | T04-T06 | L | Clean-device install smoke test |
| T08 | P0 | Ollama-first provider gateway | T01-T03 | L | Offline and unavailable states are clear |
| T09 | P0 | Streaming local Q&A | T08 | L | One model streams and cancels reliably |
| T10 | P0 | Resource-aware model router | T08 | L | Unsafe loads are refused or degraded |
| T11 | P0 | Voice consent and state UI | T04-T06 | L | No capture before explicit user action |
| T12 | P1 | Lightweight STT/TTS adapter | T11 | L | Engines load and unload on demand |
| T13 | P2 | Wake word and continuous conversation | T11-T12 | B | Opt-in false-trigger benchmark passes |
| T14 | P2 | Telugu language support | T12 | B | Tested quality and fallback behavior |
| T15 | P0 | Memory schema and privacy controls | T02-T03 | L | Memory off/export/delete works |
| T16 | P1 | Lightweight retrieval | T15 | L | FTS first; optional vectors stay bounded |
| T17 | P1 | Memory management UI | T15-T16 | L | Inspect and correct stored memory |
| T18 | P0 | Typed sequential task planning | T02,T08 | L | Plans are cancellable and auditable |
| T19 | P1 | Bounded retry and recovery | T18 | L | Retries cannot loop indefinitely |
| T20 | P1 | Verification and diagnostics | T18-T19 | L | Completion evidence or failure reason shown |
| T21 | P1 | Specialist agent registry | T18 | L | Roles have separate capability boundaries |
| T22 | P0 | Resource and permission policy | T02,T21 | L | Parallel/heavy work blocked in Eco mode |
| T23 | P2 | Citation-backed research agent | T21-T22 | B | Sources and conflicts are reported |
| T24 | P1 | Visible browser workspace | T04-T06 | L | Actual page, cursor, and actions visible |
| T25 | P0 | Browser approvals and injection defense | T02,T24 | L | No sensitive submission without approval |
| T26 | P1 | Browser stop/replay/reporting | T24-T25 | L | Pause, stop, and proof-of-result work |
| T27 | P2 | Windows automation allowlist | T06,T22 | B | No arbitrary command execution |
| T28 | P1 | Approved file search and real metrics | T27 | L | Path boundaries and real metrics verified |
| T29 | P1 | Reminders and notifications | T27 | L | Only user-approved reminders run |
| T30 | P2 | Permissioned screen capture | T06,T22 | B | Active-capture indicator and revoke flow |
| T31 | P2 | OCR/document/image understanding | T30 | B | Local or approved-cloud extraction works |
| T32 | P1 | Real HUD and performance modes | T09,T19 | L | HUD never reports simulated metrics as real |
| T33 | P2 | Proactive assistance rules | T29,T32 | B | Suggestions are opt-in; action requires approval |
| T34 | P0 | Tests, linting, and CI | T01 onward | L | Unit, integration, E2E checks run |
| T35 | P0 | Low-RAM hardening | T34 | L | Eco mode remains responsive under pressure |
| T36 | P1 | Install and recovery documentation | T07,T34-T35 | L | Reproducible support/runbook documentation |
| T37 | P1 | Closed-beta readiness | T34-T36 | L | Rollback and acceptance suite approved |

## Initial resource budgets

- Electron shell and lazy HUD: 180-350 MB RAM.
- Backend and SQLite: 80-180 MB RAM.
- One 1B quantized model: roughly 1.5-2.5 GB RAM.
- One 3B quantized model: roughly 3-4.5 GB RAM.
- Local tiny/base STT: roughly 300 MB-1.2 GB RAM, on demand only.
- Visible browser workspace: roughly 300-700 MB+ RAM, so suspend/unload the model under pressure.

## Delivery sequence

1. Foundation/security and Electron shell: 2-3 weeks.
2. CPU-first Ollama chat, resource modes, HUD: 2-3 weeks.
3. Consent-first voice and memory: 2-4 weeks.
4. Sequential orchestration and visible browser workspace: 3-5 weeks.
5. Testing and lightweight release candidate: 2-3 weeks.

Expected initial MVP duration: 11-18 weeks for one developer. Advanced hardware capabilities remain optional later phases.

## T01 completion notes

- Declared and pinned the system-information dependency already used by the backend.
- Added a repeatable health/status smoke test and a 32 KB JSON request limit.
- Replaced simulated network and unsupported-sensor values with explicit `connected`, `unavailable`, or `null` status values.
- Applied dependency remediations and verified `npm audit` reports zero known vulnerabilities.

## T02 completion notes

- Bound the dashboard API to loopback by default and reject non-loopback requests.
- Removed permissive CORS, added baseline browser security headers, and documented the permission matrix.
- Validated dashboard settings, bounded log retrieval, and removed upstream error details from weather responses.

## T03 completion notes

- Added redacted, retention-bounded audit records for settings, command, and module actions.
- Added a local-only audit inspection endpoint and documented secure configuration rules.

## T04 completion notes

- Added a lightweight Electron shell that starts the local backend only when the desktop app is opened.
- Sandboxed the renderer with context isolation, no Node integration, denied browser permissions, and denied popup/external navigation.
- Kept the preload empty until the reviewed, least-privilege IPC gateway in T06.

## T06 completion notes

- Added one renderer API: `window.jarvisDesktop.getAppInfo()` returns only app version, platform, and runtime.
- Rejected IPC calls not sent by the active local dashboard and exposed no generic send/listen bridge.
- Deferred all filesystem, shell, Windows automation, and permission controls to separate approval-gated tasks.

## T08 completion notes

- Added an Ollama-first provider status gateway that accepts only loopback HTTP configuration.
- Reports local availability, installed model metadata, and a clear unavailable state without downloading or loading models.
- Cloud AI status is explicitly disabled; no cloud endpoint or key configuration is introduced.

## T09 completion notes

- Added bounded single-model local chat streaming through the Ollama API, delivered as server-sent events.
- Added user-controlled request IDs and a cancellation endpoint; disconnecting the stream also aborts the provider request.
- Rejected invalid models, unsupported message roles, oversized conversations, and non-loopback provider URLs.

## T10 completion notes

- Added persisted Eco, Standard, and Cloud-Assisted performance policies with resource-aware local-chat admission checks.
- Eco accepts one verified small local model; Standard and Cloud-Assisted verify installed model bytes and total/free RAM before allowing a larger local model.
- Cloud-Assisted is a visible policy selection only: it does not configure a provider, send data, or enable cloud AI.

## T11 completion notes

- Removed automatic microphone activation at startup and added an explicit Wake Word Mode consent control.
- Wake Word Mode supports wake, sleep, time-aware greetings, and approval-gated YouTube search requests.
- File, Windows, and arbitrary external actions remain unavailable; the app exposes no file IPC surface.

## T15 completion notes

- Added local-only, bounded short-term and persistent memory with memory disabled by default.
- Added explicit enable/disable, inspect, export, delete, and clear operations with audit records that never contain memory content.

## T18 completion notes

- Added a local SQLite-backed typed task planner with bounded `log` and `delay` step types.
- Plans execute sequentially, can be cancelled while waiting, retain a bounded history, and emit content-free audit records.
- Windows, file, and browser actions remain excluded until their explicit permission controls are implemented.

## T22 completion notes

- Added a bounded local permission-request ledger for browser, Windows, file, and external capabilities; every request starts pending and expires automatically.
- Approval, denial, and revocation are explicit state changes. Audit entries keep only a request ID and capability, never the user-visible operation text.
- Enforced the configured one-active-task resource budget before starting a planner task; no browser, Windows, file, shell, or external action is executed by this policy layer.

## T24 completion notes

- Added a visible Electron browser workspace for approved public quick-access sites, with the native cursor visible throughout.
- Opening a workspace requires a matching, approved browser permission request; only the fixed HTTPS quick-access host allowlist is accepted.
- New windows and navigation to non-allowlisted hosts are denied. The user closes the workspace with Escape.

## T25 completion notes

- Browser workspace approval is now a cryptographically random, short-lived, single-use token bound to the exact canonical target, `open-browser-workspace` action, and an Electron-generated session ID. The top-level workspace frame may load only that approved target; another destination requires a new approval.
- Approved requests expire, revoked requests revoke issued tokens, and consumed or mismatched tokens cannot be replayed.
- Each workspace uses an isolated in-memory Electron `temp:` session and clears its storage/cache when closed; no JARVIS IPC bridge is exposed to website content.
- Website instructions are treated as untrusted data. Popups, downloads, webviews, non-allowlisted main-frame navigation, WebSockets, non-read network requests, and HTML form submission paths are denied by default.
- Sensitive browser actions—including uploads, payments, messages, external posts, and form submissions—remain unavailable in this slice. A future task must present the exact action and target for a new explicit user approval before any such capability is introduced.
