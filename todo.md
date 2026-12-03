# JARVIS CPU-First Development TODO

## Operating constraints

- Target the current Windows laptop first: Intel Core i5-1135G7 (4 cores / 8 threads), 12 GB RAM, Intel Iris Xe integrated graphics.
- Support CPU-only operation with one quantized 1B-3B local model loaded at a time.
- Keep cloud providers optional and disabled by default.
- Run agents sequentially in Lightweight Mode.
- Never enable microphone, camera, screen capture, browser actions, Windows actions, or external communication without visible state and explicit user approval.

## Immediate MVP

- [x] T01 Establish a reproducible runtime baseline and memory budget.
- [x] T02 Define the threat model, permission matrix, and sensitive-action approval rules.
- [x] T03 Add secure configuration, redacted audit logs, and retention controls.
- [x] T04 Build the lightweight, secure Electron shell.
- [x] T06 Expose a narrow, typed Electron IPC gateway.
- [x] T08 Add an Ollama-first provider gateway; cloud integrations stay disabled.
- [x] T09 Implement streaming local conversational Q&A.
- [x] T10 Add Eco, Standard, and Cloud-Assisted performance modes.
- [x] T11 Add explicit Wake Word Mode consent, visible mic state, and approval-gated voice actions.
- [x] T15 Add privacy-controlled short-term and persistent memory.
- [x] T18 Implement a sequential, cancellable task planner and executor.
- [x] T22 Enforce per-task resource budgets and permissions.
- [x] T24 Add a visible, approval-gated browser task workspace.
- [x] T25 Add one-time browser approvals and injection defenses.
- [ ] T32 Drive the HUD from real task, model, and system state.
- [ ] T34 Establish automated tests, linting, and CI checks.
- [ ] T35 Validate low-RAM responsiveness and graceful degradation.

## Deferred until the lightweight MVP is proven

- [ ] Continuous wake-word listening and Telugu packs.
- [ ] Parallel multi-agent work.
- [ ] Local vision models and advanced multimodal processing.
- [ ] Broad Windows automation.
- [ ] Proactive assistance beyond user-approved reminders.
- [ ] Larger local models and GPU-specific acceleration.
