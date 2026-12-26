export function normalizeRecommendationTags(value) {
  let source = value;
  if (typeof source === 'string') {
    const trimmed = source.trim();
    if (trimmed.startsWith('[')) {
      try { const parsed = JSON.parse(trimmed); if (Array.isArray(parsed)) source = parsed; } catch (_) {}
    }
    if (typeof source === 'string') source = source.split(/[\\s,]+/);
  }
  if (!Array.isArray(source)) return [];
  const tags = [], seen = new Set();
  for (const value of source) {
    const tag = String(value ?? '').trim().replace(/^#+/, '').toLocaleLowerCase();
    if (!/^[\\p{L}\\p{N}_]{1,30}$/u.test(tag) || seen.has(tag)) continue;
    seen.add(tag); tags.push(tag);
    if (tags.length >= 50) break;
  }
  return tags;
}
export async function readRecommendationTags(identity, queryD1, ensureUsersTable) {
  if (!identity || typeof queryD1 !== 'function' || typeof ensureUsersTable !== 'function') throw new TypeError('A verified identity and database readers are required');
  await ensureUsersTable();
  let sql, params;
  if (identity.identityType === 'google' && typeof identity.email === 'string' && identity.email.trim()) {
    sql = "SELECT hash_recom FROM users WHERE email = ? COLLATE NOCASE LIMIT 1";
    params = [identity.email.trim().toLowerCase()];
  } else if (identity.identityType === 'guest' && /^\\d{6}$/.test(String(identity.guestCode || ''))) {
    sql = "SELECT hash_recom FROM users WHERE guest_code = ? AND identity_type = 'guest' LIMIT 1";
    params = [String(identity.guestCode)];
  } else throw new TypeError('A valid Google or guest identity is required');
  const result = await queryD1(sql, params);
  return normalizeRecommendationTags(result?.[0]?.results?.[0]?.hash_recom);
}
