export function normalizeHashtags(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const tokens = raw.split(/[\s,]+/).filter(Boolean);
  const tags = [];
  const seen = new Set();
  for (const token of tokens) {
    const tag = token.replace(/^#+/, "");
    if (!tag || !/^[\p{L}\p{N}_]{1,30}$/u.test(tag)) {
      throw new Error("Hashtags can contain only letters, numbers and underscores (up to 30 characters).");
    }
    const key = tag.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push("#" + tag);
    if (tags.length > 10) throw new Error("Add up to 10 hashtags only.");
  }
  return tags.join(" ");
}
