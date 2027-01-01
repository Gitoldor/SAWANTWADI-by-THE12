const API = process.env.SAWANTWADI_PAYMENTS_API || "https://sho1re1-payments.onrender.com";
const secret = String(process.env.DOTS_CREDIT_CRON_SECRET || "");
if (!secret) throw new Error("DOTS_CREDIT_CRON_SECRET is not configured.");
const response = await fetch(API + "/api/credit/repay-due", {
  method: "POST",
  headers: {
    "Accept": "application/json",
    "x-dots-credit-cron-secret": secret
  },
  cache: "no-store"
});
const result = await response.json().catch(() => ({}));
if (!response.ok || result.success !== true) {
  throw new Error(result.error || "Dots Credit repayment sweep failed with HTTP " + response.status);
}
console.log("Dots Credit repayment sweep completed:", JSON.stringify(result));
