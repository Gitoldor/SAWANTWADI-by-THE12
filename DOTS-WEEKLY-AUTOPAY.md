# Weekly Dots packages

The wallet provides four weekly packages:

| Package | Weekly Dots | Included features |
| --- | ---: | --- |
| Starter | 109 | PRO PhotoSwipe slide and swipe-to-dismiss notifications |
| Plus | 124 | Starter features plus location customization |
| Max Plus | 159 | Plus features plus Marker Studio and Cloud Saves |
| Ultra | 199 | Max Plus features plus MAX Drive, multiplayer and MAX 3D |

Each successful weekly charge credits the package's Dots directly into the existing `balance` table. The package features are enabled for the paid seven-day period.

## Automatic weekly billing

The recurring path uses Razorpay Subscriptions with weekly billing and UPI AutoPay. The user authorises the mandate once. The payment API only credits Dots after a signed `subscription.charged` webhook has been validated. Payment IDs are unique so webhook retries cannot credit the same weekly refill twice.

The default mandate length is 520 weekly billing cycles (about 10 years), with a maximum of 520 cycles in this app. Set `RAZORPAY_WEEKLY_CYCLES` to a different positive value if required (maximum 520).

Required Render environment variables for `sho1re1-payments`:

- `DOTS_WEEKLY_AUTOPAY_ENABLED=true` (set this only after the credentials and webhook are configured and tested)
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- `DOTS_WEEKLY_109_PRICE_PAISE`
- `DOTS_WEEKLY_124_PRICE_PAISE`
- `DOTS_WEEKLY_159_PRICE_PAISE`
- `DOTS_WEEKLY_199_PRICE_PAISE`

Prices are integer paise (for example, `1000` means ₹10.00). Package prices have intentionally been left unset until the owner chooses them. The wallet keeps purchase buttons disabled while a package price is unset.

Configure a Razorpay webhook pointing to:

`https://sho1re1-payments.onrender.com/api/dots/razorpay/webhook`

Subscribe to these events:

- `subscription.charged`
- `subscription.authenticated`
- `subscription.activated`
- `subscription.pending`
- `subscription.halted`
- `subscription.paused`
- `subscription.resumed`
- `subscription.cancelled`
- `subscription.completed`

Use the same webhook secret in the Razorpay dashboard and `RAZORPAY_WEBHOOK_SECRET`. Keep all Razorpay keys on the Render server; never put them in frontend files.

The wallet's Cancel weekly AutoPay control requests cancellation at the end of the current paid cycle. The already-paid period remains available until its expiry.

## Existing one-time payments

The existing one-time Dots top-up packs and their FamGateway verification flow remain separate. When Razorpay AutoPay is not configured, weekly packages can use the older manual weekly renewal path only if FamGateway and package prices are configured.
