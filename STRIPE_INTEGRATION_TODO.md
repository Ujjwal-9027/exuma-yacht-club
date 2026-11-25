# Stripe Integration Setup

This file is the single source of truth for remaining Stripe setup steps.

## Values to Replace

The following values are placeholders and must be updated before going live.

**Files containing placeholders:**
- [.env.example](.env.example)

| Field | Current Value | What to Set |
|-------|--------------|-------------|
| STRIPE_SECRET_KEY | `sk_test_replace-me` | Your Stripe test secret key, or a live secret key only in production. |
| STRIPE_WEBHOOK_SECRET | `whsec_replace-me` | Your webhook signing secret from the Stripe Dashboard. |

## Configured Parameters

**Files containing configured parameters:**
- [src/lib/payments/index.ts](src/lib/payments/index.ts)
- [src/app/api/payments/stripe/webhook/route.ts](src/app/api/payments/stripe/webhook/route.ts)

| Parameter | Value |
|-----------|-------|
| Checkout UI | Stripe-hosted Checkout page |
| Stripe API object | Checkout Session |
| amount/currency | Server-calculated total, USD |
| payment methods | Enabled payment methods in the Stripe account |
| success/cancel URLs | Order confirmation and cancellation pages on the website |
| API version | `2026-11-18.endive` |

`payment_method_collection` is omitted because mode is `payment`; it is only required for subscription mode.

## Setup and Next Steps

1. Copy `.env.example` to `.env.local`.
2. Set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `PAYMENT_PROVIDER=stripe`.
3. Use matching test-mode keys while developing; keep the secret and webhook keys server-side.
4. Restart Next.js after changing environment variables.
5. Configure a Stripe webhook endpoint for `/api/payments/stripe/webhook` and subscribe to `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, and `checkout.session.async_payment_failed`.
6. Verify the deployed URL in Stripe's Dashboard. Use `http://localhost:3000` for local development and HTTPS in production.

### How It Works

The checkout API calculates the merchandise, delivery, tax and fee total on the server, reserves inventory, and creates a Stripe Checkout Session in USD. The customer is redirected to Stripe's hosted payment page. Stripe webhooks verify payment and update the protected order record. Successful payments return to the order confirmation page, which polls the payment-status endpoint until Stripe confirms settlement. Cancelled sessions return to the website's cancellation page. Session creation uses an idempotency key tied to the order reference.

### Testing

Use Stripe test mode and test card `4242 4242 4242 4242` with a future expiry, any CVC, and a matching billing postal code. Do not use live cards in test mode.

### Next Steps

- Verify catalog products, shipping charges, taxes, currency, and order totals.
- Test successful payment, cancellation, session expiration, and webhook retries with Stripe test credentials.
- Confirm order fulfillment and inventory updates in the admin order workflow.
- Hotel reservations still use the external booking link. The app has no reservation records, room availability transaction, or reservation finalization API, so hotel payments and booking confirmation cannot be enabled until that integration exists.
- Admin payment reporting, Stripe dashboard deep links, and full/partial Stripe refunds remain to be implemented.
- Run end-to-end test mode scenarios and confirm webhook delivery in Stripe Dashboard before considering production credentials.

Resources: https://support.stripe.com and https://docs.stripe.com/mcp
