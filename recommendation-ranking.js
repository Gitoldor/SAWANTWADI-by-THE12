(function (root) {
  'use strict';
  function normalizeTags(value) {
    var source = value;
    if (typeof source === 'string') {
      var trimmed = source.trim();
      if (trimmed.charAt(0) === '[') {
        try { var parsed = JSON.parse(trimmed); if (Array.isArray(parsed)) source = parsed; } catch (_) {}
      }
      if (typeof source === 'string') source = source.split(/[\s,]+/);
    }
    if (!Array.isArray(source)) return [];
    var seen = new Set(), result = [];
    source.forEach(function (entry) {
      var tag = String(entry == null ? '' : entry).trim().replace(/^#+/, '').toLocaleLowerCase();
      if (!/^[\p{L}\p{N}_]{1,30}$/u.test(tag) || seen.has(tag) || result.length >= 50) return;
      seen.add(tag); result.push(tag);
    });
    return result;
  }
  function matchCount(item, interests) {
    var wanted = new Set(normalizeTags(interests));
    if (!wanted.size || !item) return 0;
    var tags = normalizeTags(item.hashtags != null ? item.hashtags : item.hashTags);
    return tags.reduce(function (count, tag) { return count + (wanted.has(tag) ? 1 : 0); }, 0);
  }
  function rank(items, interests, baseScore) {
    var source = Array.isArray(items) ? items : [];
    var wanted = normalizeTags(interests);
    if (!wanted.length && typeof baseScore !== 'function') return source.slice();
    return source.map(function (item, index) {
      var base = typeof baseScore === 'function' ? Number(baseScore(item, index)) : index;
      if (Number.isNaN(base)) base = Infinity;
      var boost = Math.min(matchCount(item, wanted) * 12, 36);
      return { item: item, index: index, score: base - boost };
    }).sort(function (a, b) { return (a.score - b.score) || (a.index - b.index); })
      .map(function (entry) { return entry.item; });
  }
  root.Sho1re1RecommendationRanking = { normalizeTags: normalizeTags, matchCount: matchCount, rank: rank };
})(typeof window !== 'undefined' ? window : globalThis);
