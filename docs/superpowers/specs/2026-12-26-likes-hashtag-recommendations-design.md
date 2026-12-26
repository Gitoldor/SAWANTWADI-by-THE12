# Likes-based hashtag recommendation design

## Intent
Use each user's real liked-post hashtags to make matching Sawantwadi content appear much earlier without removing GPS relevance or hiding ordinary nearby content.

## Behavior
- The map carousel keeps its current GPS/manual-origin distance ordering as the baseline.
- A strong hashtag relevance score is applied as a large ranking boost, while distance remains a meaningful counterweight. Matching posts can move substantially upward and naturally interleave with nearby non-matching posts; they are not all forced into a separate top block.
- Posts with no matching tags remain eligible and retain distance-based ordering relative to one another.
- If the user has no saved hashtag interests, or the profile request fails, the current GPS-only order is unchanged.
- The From Sawantwadi feed uses the same relevance signal; it remains a mixed feed rather than grouping every matching item together.
- Only hashtags accumulated from actual likes are used. Do not restore seeded test interests.

## Data and implementation
- Read `users.hash_recom` through an authenticated Render API endpoint using the existing signed Google or guest session; never expose another user's profile.
- Reuse the existing `nearby-sort.js` ranking hook for the map. Add a small shared ranking helper for normalized hashtag matching and weighted ranking.
- Re-rank the Bento feed after its existing data load, without an additional posts/media fetch.
- Keep the existing GPS/manual map origin behavior, saved filters, card rendering, and post data untouched.

## Approaches considered
1. Soft score adjustment: too weak for the user's clarified requirement.
2. Large relevance boost combined with distance: selected; strong personalization while preserving geographic discovery and natural mixing.
3. Fixed insertion slots: rejected because it creates artificial patterns and can push content regardless of actual distance.

## Constraints and non-goals
- Keep requests lightweight: one profile-interest read per page/app session, with in-memory reuse where possible.
- No new analytics, likes, schema changes, or UI controls.
- No GPS permission prompt added solely for recommendations; use the existing nearby origin on the map and available coordinates on the feed.
- Do not alter map markers, GPS recentering, or manual map-tap origin selection.
