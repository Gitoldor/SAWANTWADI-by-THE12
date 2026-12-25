export function hasActiveBusinessPlan(membership, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!membership || typeof membership !== "object") return false;
  const plan = String(membership.plan || "").trim().toUpperCase();
  return Number(membership.enabled) === 1 &&
    Number(membership.expires_at) > Number(nowSeconds) &&
    plan.startsWith("BUSINESS_");
}
