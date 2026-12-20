# Question 3: What if it is sent twice, out of order, or with different numbers?

Read this when the code enforces a limit ("once", "at most N", "only if balance allows"), handles money, points, stock or subscriptions, or walks the user through several steps.

- [3.1 Race conditions (limit overrun)](#31-race-conditions-limit-overrun)
- [3.2 Client-controlled values and skipped steps](#32-client-controlled-values-and-skipped-steps)
- [3.3 Payment confirmed without checking the amount](#33-payment-confirmed-without-checking-the-amount)
- [3.4 OTP, 2FA and reset-code flows](#34-otp-2fa-and-reset-code-flows)
- [3.5 No limits on expensive or abusable actions](#35-no-limits-on-expensive-or-abusable-actions)
- [3.6 Access that outlives the payment](#36-access-that-outlives-the-payment)

## 3.1 Race conditions (limit overrun)

**Mismatch.** The code reads "check the limit, then act" as one step. The database sees two. Parallel requests all pass the check before any of them records the action.

**Look for**

- Check-then-act written as separate statements with no lock: coupon, voucher and gift-card redemption, loyalty stamps and reward claims, balance check then debit, withdrawals and transfers, stock decrement, "one per user" rules (votes, reviews, referrals, invitations, free trials), single-use tokens (reset links, magic links, one-time codes), rate-limit and attempt counters that are read and then written.
- State held in the session between the check and the action.
- Multi-step creation where an object briefly exists half-initialized (created first, then given its owner, role or verification flag in a second write).
- "The window is too small to hit" as the only defence. Published techniques make many requests arrive together, so windows of a few milliseconds are reachable from outside.

**Fix**

- Make the check and the write a single atomic operation:
  - a conditional update, then inspect the affected-row count: `UPDATE coupons SET used_at = now() WHERE id = ? AND used_at IS NULL`
  - a unique constraint for "once per user" facts: `UNIQUE (user_id, reward_id)`
  - a transaction with a row lock (`SELECT ... FOR UPDATE`) or serializable isolation for read-modify-write on balances
  - atomic increment-and-check for counters and rate limits
- Idempotency keys on money and reward operations, so retries and duplicates collapse into one.
- Create objects fully formed in one insert.
- Reconcile totals regularly and alert on repeated redemption attempts for the same code or reward.

**Regression tests**

- In a test environment, send N identical requests in parallel to each single-use action: exactly one succeeds, and the final balance, stock or counter is correct.
- N parallel wrong attempts against a login or code check are counted as N.

**Sources**

- PortSwigger Web Security Academy, Race conditions: https://portswigger.net/web-security/race-conditions
- PortSwigger Research, Smashing the state machine: https://portswigger.net/research/smashing-the-state-machine

## 3.2 Client-controlled values and skipped steps

**Mismatch.** The server assumes requests come from its own UI, in the order the UI sends them, carrying the numbers the UI displayed. Any HTTP client can send other numbers in another order.

**Look for**

- Money or entitlement values accepted from the request: price, total, discount, tax, shipping, currency, points, plan, `isPaid`, `status`.
- Missing range checks: negative, zero, fractional or enormous quantities, rounding at currency conversion, coupon stacking, a currency change between steps.
- Workflow steps that can be called directly: confirming without paying, downloading before purchase, verified-only actions before verification, the last step of sign-up without the earlier ones.
- Validation that exists only in frontend code: disabled buttons, hidden fields, JavaScript checks.
- One endpoint that changes behaviour on a client-set flag (`?admin=true`, `step=3`).

**Fix**

- The server recomputes every money value from its own data. The request carries product ids and quantities, nothing else.
- Validate type, range and sign of every number: integers for quantities, fixed-point for money.
- Model the workflow as a state machine on the server. Each step checks the stored state for this order or session. Clients cannot set status.

**Regression tests**

- A tampered price or total is ignored, and the charged amount equals the server's price.
- Negative and absurd quantities are rejected.
- Each step called out of order is rejected and leaves state unchanged.

**Sources**

- PortSwigger Web Security Academy, Business logic vulnerabilities: https://portswigger.net/web-security/logic-flaws
- PortSwigger Web Security Academy, Examples of business logic vulnerabilities: https://portswigger.net/web-security/logic-flaws/examples

## 3.3 Payment confirmed without checking the amount

The price field can be locked down perfectly and this still happens, because the weakness is in what the server does *after* payment.

**Mismatch.** One part of the system knows what the order costs. Another part hears "payment succeeded". Nobody compares the two, so a successful payment of any amount confirms the order.

**Look for**

- Order confirmation triggered by a success signal alone: the browser returning to a success URL, a client call saying payment is done, or a webhook whose status is read while its amount, currency and order reference are not.
- The amount to charge sent by the client when the payment is created, separately from the stored order total.
- A cart or order that can still be edited after the payment is created: items added, quantities changed, currency switched.
- One payment reference accepted for more than one order. Partial payments and refunds not reflected in order state.

**Fix**

- Create the payment on the server from the stored order total.
- Before marking an order paid, verify with the provider (a signed webhook or an API lookup, see `integrations.md`, 5.2) that status, amount, currency, order reference and payer all match the order. Pending becomes paid only on an exact match.
- Lock the order once payment starts. Any change creates a new payment.
- Each payment confirms one order, once: a unique constraint on the payment reference and an idempotency key.
- Reconcile provider records against orders regularly, alert on mismatches, and log every state change.

**Regression tests**

- A verified payment event for less than the order total does not confirm the order.
- The wrong currency, the wrong order reference and a reused payment reference do not confirm it either.
- An order changed after payment creation is not confirmed by the old payment.
- The browser reaching the success URL with no provider confirmation leaves the order pending.

**Sources**

- OWASP Web Security Testing Guide, Test Payment Functionality: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/10-Business_Logic_Testing/10-Test-Payment-Functionality
- PortSwigger Web Security Academy, Business logic vulnerabilities: https://portswigger.net/web-security/logic-flaws

## 3.4 OTP, 2FA and reset-code flows

**Mismatch.** A six-digit code is treated as a secret, but with unlimited guesses it is only a million tries. The second step is treated as mandatory, but only the UI enforces the order.

**Look for**

- No attempt limit per account and code. Limits keyed only by IP address, session or device, all of which are cheap to change. A limit that resets when a new code is requested.
- Codes that stay valid after use, after a newer code is issued, or for a long time.
- A session that is fully authenticated after the password step, with the second factor as a page the client is expected to visit.
- Other login paths without the second factor: mobile or legacy APIs, social login, "remember me", a password reset that logs the user straight in.
- The server trusting a client-sent result (`verified: true`), or returning the code or token in a response.
- Different responses for known and unknown accounts.

**Fix**

- Count failed attempts on the server per account and purpose. After a small number, invalidate the code and require a new one. Throttle issuing and resending.
- Codes are short-lived, single-use, invalidated on success and when replaced, stored hashed, and tied to one user and one purpose.
- Two-stage sessions: after the password, a limited "pending" session that can only call the verify endpoint. The server issues the full session after verification.
- Every authentication path enforces the same factor policy, and password reset does not bypass it.
- Uniform responses and timing whether or not the account exists.

**Regression tests**

- Limit + 1 wrong codes, then the correct one: rejected.
- The old code after a resend, and a used code a second time: rejected.
- A password-only session calling a protected endpoint is refused on every API surface.

**Sources**

- OWASP Multifactor Authentication Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html
- OWASP Web Security Testing Guide, Testing Multi-Factor Authentication: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/04-Authentication_Testing/11-Testing_Multi-Factor_Authentication
- OWASP Forgot Password Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html

## 3.5 No limits on expensive or abusable actions

OWASP API4:2023. Studies of AI-generated apps report that controls like these are usually not attempted at all, as opposed to attempted and done wrong.

**Mismatch.** The code handles one polite request correctly. Nobody decided what happens at ten thousand.

**Look for**

- No rate limiting on login, sign-up, password reset, code verification (3.4), email or SMS sending, search, export, file upload, or calls to a paid model.
- List endpoints with no cap on page size. Uploads with no size or type limit. No request body limit. Expensive queries built from user-controlled filters.
- Per-request costs at a third party (SMS, email, AI, maps) with no quota and no spending limit at the provider.
- Sign-up bonuses or referral rewards that a script can farm.

**Fix**

- Rate limits per account and per client, stricter on sensitive endpoints, with throttling of repeated sensitive operations.
- Maximum sizes for payloads, pages, arrays and uploads, validated on the server.
- Timeouts and resource caps on serverless functions and containers.
- Spending limits or billing alerts at every paid provider.
- Verified email or bot checks where sign-up grants something of value.

**Regression tests**

- The request after the limit gets a 429.
- An oversized page size, payload or upload is rejected.
- A configuration check that spending limits or alerts exist.

**Sources**

- OWASP API4:2023 Unrestricted Resource Consumption: https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/
- SecurityWeek, on Tenzai's test of five coding agents: https://www.securityweek.com/vibe-coding-tested-ai-agents-nail-sqli-but-fail-miserably-on-security-controls/

## 3.6 Access that outlives the payment

Subscriptions, trials, credits and one-off purchases.

**Mismatch.** The code that grants access listens for "paid". Nothing listens for "refunded", "cancelled", "payment failed" or "disputed", so an entitlement granted once stays for good.

**Look for**

- Webhook handlers that act only on the first success (checkout completed, first invoice paid). No handling of subscription cancelled, downgraded or past due, renewal payment failed, refund, or dispute.
- The entitlement stored as a flag or plan name that is set once, with no subscription id, status or period end beside it.
- Trials that restart: a new sign-up with another address, cancel and resubscribe, or a trial flag the client sends.
- Downgrades that leave over-limit seats, projects or features active.
- Credits granted when the checkout is created instead of when payment is confirmed, credits not taken back on refund, or one grant event applied twice (see `integrations.md`, 5.2).
- Events applied in arrival order. Providers do not guarantee order, so an older "active" event arriving after "cancelled" switches access back on.
- The plan read from a long-lived token or cached session after it has changed.

**Fix**

- Treat the entitlement as a copy of the provider's record: store the subscription id, status and current period end, and grant access only while the status is an allowed one and the period has not ended.
- Handle the whole lifecycle. For Stripe that means at least `customer.subscription.updated` and `customer.subscription.deleted`, `invoice.paid` and `invoice.payment_failed`, `charge.refunded` and `charge.dispute.created`. On each event, fetch the current object from the provider instead of trusting the order events arrived in.
- A scheduled reconciliation that compares the provider's state with local entitlements and alerts on differences.
- Trial eligibility decided on the server, per verified identity or payment method.
- On downgrade, enforce the lower limits on the server: over-limit resources become read-only or are blocked.
- Credits as a ledger: grants and reversals are rows keyed by the provider's event id, so each applies once.
- Paid features check the database at request time, or tokens are short-lived.

**Regression tests**

- A verified cancellation event: access ends at the period end and not before. A verified refund or dispute: access or credits are withdrawn.
- A failed renewal: access ends after the grace period.
- An older "active" event delivered after a "cancelled" one leaves the subscription cancelled.
- A second trial for the same identity is refused.
- The same grant event delivered twice adds credits once.
- After a downgrade, creating one more over-limit resource is refused.

**Sources**

- Stripe, Using webhooks with subscriptions: https://docs.stripe.com/billing/subscriptions/webhooks
- Stripe, Disputes: https://docs.stripe.com/disputes
- OWASP Web Security Testing Guide, Test Payment Functionality: https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/10-Business_Logic_Testing/10-Test-Payment-Functionality
