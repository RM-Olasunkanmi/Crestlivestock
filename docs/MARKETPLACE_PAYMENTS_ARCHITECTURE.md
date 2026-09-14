# Marketplace payments architecture

Status: **NOT IMPLEMENTED.** No payment provider is integrated, no card data is collected or
stored anywhere in this codebase, and no code in this repository moves money. This document is a
forward-looking design only, written so a future engineer does not invent an ad hoc, unreviewed
payment path when a buyer/seller flow starts asking for one.

## Why nothing exists yet

Order fulfillment today (`marketplace_orders.status = 'fulfilled'`) is a manual attestation by the
seller — it means "this trade happened," not "money moved through Crest." That is intentional:
committing to a payment processor is a business decision (which provider, which countries, whose
compliance obligations) that has not been made, and building a fake or half-wired payment flow
would be actively dangerous — a farmer could believe money is protected when it is not.

## Provider abstraction (design, not code)

When a provider decision is made, introduce a `PaymentProvider` boundary analogous to
`IntegrationAdapter` (`src/domain/integrations.ts`) and `Mailer` (`src/server/mail.ts`):

- `createPaymentIntent(order): PaymentIntentRef` — never store raw card/bank details; only the
  provider-issued reference.
- `handleWebhook(rawBody, signature): PaymentEvent` — signature verification modeled on
  `verifyIntegrationSignature` (HMAC/provider-scheme, replay window, constant-time compare).
- `refund(paymentId, amount)`.

## Order/payment relationship

A `marketplace_payments` table (not yet created) would reference `marketplace_orders(id)` the same
way `marketplace_revenue_links` does today — one row per order, append-only status history via a
companion `_events` table (mirroring `marketplace_order_events`), never mutated in place.
`status = 'fulfilled'` on the order should eventually be driven by a confirmed payment webhook
rather than a free-standing seller attestation, but that change must not happen silently — it
changes what "fulfilled" means to every existing user of the field.

## Webhook verification

Every provider (Paystack, Flutterwave, Stripe, etc.) has its own signature scheme; do not reuse
`verifyIntegrationSignature` verbatim — copy its *properties* (constant-time comparison, replay
window, reject on any malformed header) but implement the provider's actual algorithm.

## Refunds, fees, settlement, currency, reconciliation

None of these have a design yet beyond "must exist before payments ship." At minimum: refunds
need their own state machine and audit trail (not a soft-delete of the payment row); a platform
commission, if any, needs to be a decision made explicitly by product/finance, not inferred from
code; settlement/reconciliation needs a scheduled job comparing provider payout reports against
`marketplace_payments`, which does not exist. Currency handling should reuse the existing
`currencies` enum in `src/domain/economics.ts` rather than inventing a second currency list.

## What must NOT happen

- No fake/simulated payment success path in any environment that could be confused with
  production data.
- No card/bank credential ever touches Crest's own database — only provider-issued tokens/
  references.
- No silent creation of `economic_records` from a payment webhook without the same explicit,
  auditable pattern `MarketplaceService.revenue()` already uses for manual fulfillment.
