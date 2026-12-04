# Sawantwadi Stability and Low-End Performance Design

**Date:** 2026-12-04

## Intent
Audit and harden the existing Sawantwadi / THE12 web app so it remains responsive on low-memory, slower Android phones while preserving every existing screen, visual design, gesture, map behavior, account/payment rule, and feature.

## Goals
- Find and fix demonstrable runtime bugs, lifecycle leaks, excessive DOM observation, unnecessary work, and expensive repeated rendering.
- Reduce startup work and background CPU/network use where dependencies allow.
- Keep MAX-only features lazy-loaded and preserve existing data/API behavior.
- Add repeatable syntax and regression checks where the repository has no test harness.

## Non-goals
- No redesign, layout changes, feature removals, feature-gating changes, API/schema changes, or changes to pricing/auth/payment behavior.
- No map-library migration or broad rewrite.
- No speculative "optimization" that changes interaction timing or visible behavior.

## Constraints
- Vanilla HTML/CSS/JS and GitHub Pages; no build system or package manifest is present in the repository root.
- Mobile-first; prioritize low CPU, memory, data usage, and stable touch interactions.
- Preserve current script dependency order and public globals.
- Make small, independently verifiable changes; do not claim device-level results without device testing.

## Approaches
1. **Broad rewrite / framework migration:** rejected because it risks UI/UX and behavior regressions and adds runtime/build weight.
2. **CSS-only performance overrides:** rejected as insufficient for lifecycle and DOM-observer issues.
3. **Evidence-led, incremental hardening:** selected. Audit the actual page/script graph, fix verified hotspots in small steps, add regression/syntax checks, and preserve current behavior.

## Acceptance
- Existing UI, UX, map, carousel, login, saves, MAX, multiplayer, and media behavior remain unchanged.
- No unnecessary document-wide observers or unbounded recurring work remain in reviewed paths.
- JavaScript syntax checks pass for every repository JS file.
- Each code change has a focused regression check or a documented reason an automated check is unavailable.
- Report remaining risks and any checks that could not be run.
