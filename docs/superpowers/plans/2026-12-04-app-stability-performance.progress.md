# SDD ledger — plan: docs/superpowers/plans/2026-12-04-app-stability-performance.md

- Ruling: use the connected GitHub repository's main branch rather than a local worktree — the user explicitly authorized direct implementation with “Do”, and no local Git/worktree tool is exposed in this session; cost if wrong: changes land directly on the shared branch.
- Task 1: baseline inventory started; all root HTML/JS entries and 47 JavaScript files were enumerated, but full timer/network/error-path review remains open.
- Task 2: complete (commits ca39271, b7bda9e, bd06c10, 2f0b6f3, cec04bb, b3ea2b8, 03bc5d0, 1eccec7, 6d9d42e, a147ec6). Inline regression assertions: 5/5 pass. Syntax parse: all 46 classic JS files pass; Cloudflare Worker is an ES module and was excluded from Function-constructor parsing. Changed classic JS files all parse.
- Verification limitation: GitHub Actions returned no workflow runs for the quality-check workflow in this session, so the committed Node test suite and module-mode Worker syntax command have not been executed by CI. No live browser performance trace or physical-device test is available.
- Final review: self-review (no subagent tool). Scope limited to static, evidence-backed observer work; no UI, UX, API, auth, payment, map, or plan logic changed.

- Task 7: source-level page loading pass completed. Large inline scripts were extracted into ordered deferred classic scripts across the main map, media, Explore, Saved, Menu, Pro, multiplayer-game, and flight-simulator pages.
- Optional feature loading: YouTube preview now loads on first media-card interaction; notification sharing loads when the drawer opens or a notification deep link is present; MAX Marker Studio loads only for MAX accounts and refreshes an existing GPS marker. Saved collection images use native lazy loading.
- Main-page safeguards: Leaflet's existing blocking/fallback path was kept unchanged; classic-script global declarations and dependency order were preserved; the non-MAX GPS marker retains its previous 42px appearance.
- Multiplayer background lifecycle: periodic state sends and reconnect retries pause while the tab is hidden and resume when visible.
- Verification: syntax parsing passed for all changed classic JS files and the regression-test module; manual source assertions passed for script order/defer status across 13 pages. GitHub Actions returned no run, so the Node test suite has not been executed in CI.
- Remaining: full map/data lifecycle, media/account flows, MAX Drive RAF/route teardown, multiplayer protocol under live conditions, and on-device/browser performance measurements remain open.
- Limitation: no Lighthouse trace, network waterfall, JS heap capture, frame-rate measurement, or physical low-end Android test was available. Source-level changes do not establish actual FPS, RAM, or latency.

- Multiplayer hidden-tab hardening was tightened further: hidden visibility now cancels any already-pending reconnect timeout as well as the periodic send interval; visible tabs restart updates/reconnect.
