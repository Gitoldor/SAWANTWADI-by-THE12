# S-Coin redeem API

This API lets a separate website or app you own accept a one-time S-Coin claim.

## Create a link

The signed-in user calls:

`POST https://sho1re1-payments.onrender.com/api/coins/withdrawals`

JSON body:
```json
{
  "email": "user@gmail.com",
  "sub": "google-subject",
  "name": "User",
  "sessionToken": "the-current-Sho1re1-session-token",
  "coins": 100
}
```

The server verifies the existing Sho1re1 session, checks the balance, deducts the requested S-Coins once, and returns `withdrawal.redeemUrl`. The code is random and opaque; Gmail and amount stay in the server database, not in the URL. Links expire after 7 days.

## Claim from an integrated website

When the user opens the link in your app, read the `code` query parameter and ask the user to sign in with the same Google account. Then call:

`POST https://sho1re1-payments.onrender.com/api/coins/withdrawals/claim`

JSON body:
```json
{
  "email": "user@gmail.com",
  "sub": "google-subject",
  "name": "User",
  "sessionToken": "the-current-Sho1re1-session-token",
  "code": "code-from-the-redeem-link"
}
```

A successful response contains `claim.claimId`, `claim.email`, and `claim.coins`. Record `claimId` in your own database as the unique external credit reference before crediting the user's account. A link can only be claimed once and only by its original Gmail account.

## Important

These are S-Coin app-credit claims, not rupee, bank, or UPI payouts. Do not describe them as cash withdrawals. The receiving app must independently decide how to represent S-Coins and must never credit the same `claimId` twice. Never expose session tokens in URLs, logs, or public client code.
