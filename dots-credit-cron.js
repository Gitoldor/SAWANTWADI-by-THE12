const endpoint = "https://sho1re1-payments.onrender.com/api/dots/packages/credit-due";
const secret = process.env.DOTS_CREDIT_CRON_SECRET || "";
if (!secret) {
  console.error("DOTS_CREDIT_CRON_SECRET is missing");
  process.exit(1);
}
try {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "x-dots-cron-secret": secret }
  });
  const body = await response.text();
  console.log(body);
  if (!response.ok) process.exit(1);
} catch (error) {
  console.error("Dots credit job failed:", error.message);
  process.exit(1);
}
