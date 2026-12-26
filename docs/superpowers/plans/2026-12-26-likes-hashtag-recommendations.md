# Likes-based Hashtag Recommendations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Strongly prioritize content whose hashtags match a user's real liked-post interests while retaining GPS distance as the map's main ranking foundation and keeping results mixed.

**Architecture:** Add a small shared browser ranking helper, a signed-session Render endpoint that returns only the current user's `hash_recom`, and integrate the helper into the existing nearby map sorter and Bento feed. The client loads interests once and falls back to current ordering if unavailable.

**Tech Stack:** Existing vanilla JavaScript, Node.js 18+ test runner, Render HTTP API, Cloudflare D1.

**Spec:** `docs/superpowers/specs/2026-12-26-likes-hashtag-recommendations-design.md`

## Global Constraints
- Keep the existing GPS/manual map origin behavior unchanged.
- Matching hashtags receive a large boost, but distance remains a meaningful counterweight.
- Posts without matching tags remain eligible.
- Empty interests or a failed profile request preserve current ordering.
- Use only real interests accumulated from likes; do not restore seeded test interests.
- Do not add another places/media fetch or request GPS permission solely for recommendations.
- Keep the existing card rendering, map markers, saved filters, and analytics unchanged.

## Review Focus
- Missing or malformed `hash_recom`: return an empty list and preserve baseline ordering.
- Hashtag formats with JSON arrays, leading hashes, mixed case, or duplicate tags: normalize before matching.
- Missing/invalid coordinates: do not produce NaN or accidentally outrank valid nearby content.
- Signed-out guest and signed-in Google sessions: return only the matching identity's interests.
- Expired/invalid session or API failure: fail open to the existing ordering without blocking rendering.

---

### Task 1: Shared hashtag ranking helper

**Files:**
- Create: `recommendation-ranking.js`
- Create: `recommendation-ranking.test.js`

**Interfaces:**
- Produces `window.Sho1re1RecommendationRanking.normalizeTags(value)`, `matchCount(item, interests)`, and `rank(items, interests, baseScore)`.
- `rank` returns a new array; it does not mutate the source array. `baseScore(item, index)` supplies the existing ordering score. Strong tag matches subtract 12 ranking points per matching tag, capped at 36 points; original order breaks ties.

- [ ] Write tests for JSON/plain hashtag parsing, case-insensitive matching, duplicates, empty interests, strong multi-tag boost, stable ties, and non-mutation.
- [ ] Run `node --test recommendation-ranking.test.js` and confirm the new tests fail.
- [ ] Implement the helper with no dependencies and no DOM requirements.
- [ ] Run `node --test recommendation-ranking.test.js` and confirm all tests pass.
- [ ] Commit the helper and tests.

### Task 2: Authenticated current-user interests endpoint

**Files:**
- Modify: `server.js` on `render-read-api`
- Create: `recommendation-profile.test.js` (or extend the existing Node test suite)

**Interfaces:**
- Add `POST /recommendation-profile`; accept the existing `sessionToken` or `guestSessionToken` fields and resolve identity through `resolveIdentity`.
- Return `{ success: true, hashtags: [...] }` for the authenticated identity only.
- Invalid/missing identity returns HTTP 401. Missing user row returns an empty list. Normalize and cap returned tags at 50.

- [ ] Add tests for Google identity, guest identity, unauthenticated requests, and missing profile rows using the existing identity/session helpers or a focused extracted handler.
- [ ] Run the focused tests and confirm they fail before implementation.
- [ ] Implement the endpoint using `ensureUsersTable` and a parameterized identity-specific query.
- [ ] Run `npm test` and confirm the API test suite passes.
- [ ] Commit the Render API change.

### Task 3: Load interests once and strongly boost the map carousel

**Files:**
- Modify: `nearby-sort.js`
- Modify: `index.html` only if needed to load the shared helper before `nearby-sort.js`

**Interfaces:**
- Read the signed-in or guest session from the existing `Sho1re1Auth` API.
- Load `/recommendation-profile` once per page lifetime; reuse the result in memory.
- Pass current GPS/manual-origin distance as the baseline score to the shared rank helper.

- [ ] Add a focused test or testable adapter for session selection and fail-open behavior.
- [ ] Run the focused test and confirm it fails.
- [ ] Integrate profile loading without delaying the first map render; re-render once interests arrive.
- [ ] Verify manual map taps, GPS refresh, and recenter continue to use the same active origin.
- [ ] Verify empty interests and API failure retain exact distance-only ordering.
- [ ] Commit the map integration.

### Task 4: Apply the same boost to the Bento feed

**Files:**
- Modify: `bento-posts.js`

**Interfaces:**
- Reuse the already-loaded posts and places; do not add another feed fetch.
- Reuse the shared profile-interest promise when available; otherwise request the current user's interests once.
- Use existing randomized feed order as the baseline, with the same strong hashtag boost and stable tie ordering.

- [ ] Add tests for matched posts moving earlier, unmatched posts retaining relative order, and empty interests preserving the randomized baseline.
- [ ] Run focused tests and confirm they fail.
- [ ] Apply ranking before `makeCard` builds the cards.
- [ ] Verify search, save state, analytics observers, and Bento thumbnails still work.
- [ ] Commit the feed integration.

### Task 5: End-to-end verification

**Files:**
- Review: `nearby-sort.js`, `bento-posts.js`, `server.js`, `recommendation-ranking.js`

- [ ] Run the complete Node test suite for the Render API.
- [ ] Check the map with empty interests, one matching hashtag, multiple matching hashtags, and no-coordinate items.
- [ ] Check the Bento feed with matching and non-matching posts and confirm all content remains visible.
- [ ] Verify signed-out guest and signed-in Google account both read only their own interests.
- [ ] Review the final diff for accidental changes to GPS, map markers, login, likes, or seeded test data.
