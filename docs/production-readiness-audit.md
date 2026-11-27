# Production readiness audit

## Executive summary

**Provisional readiness: 5/10 — not cleared for production launch.**

The local source now builds cleanly, the automated suite passes, and several correctness and security issues have been addressed. The score remains limited by unverified production configuration, pending business/legal approvals, and a product-image storage design that is not durable on serverless hosting. This is a source and local-environment audit, not a production certification.

## Completed in this audit

- Fixed fulfillment email construction to use the saved order, persist tracking details before notification, include carrier and tracking number, and render a carrier tracking link when one can be resolved.
- Added tracking information to customer order details and kept missing carrier/number values optional.
- Prevented duplicate status-transition emails under concurrent fulfillment updates.
- Made the cancellation-reason field conditional on selecting the cancelled status.
- Added server-verified expiry to admin session cookies while retaining the existing 12-hour lifetime.
- Made email delivery fail closed: production requires `EMAIL_DELIVERY_ENABLED=true`, local sending requires `ALLOW_NONPRODUCTION_EMAILS=true`, and Vercel preview deployments always block delivery.
- Removed recipient, message, address, payment-amount, and provider-response details from the reviewed application logs.
- Removed local environment entries with no source references (Cashfree keys, `NOTIFY_EMAIL`, and the unused Stripe publishable key) without displaying their values. Removed an empty, unreferenced migration script and development-only delivery debug logs.
- Confirmed `public/test` is referenced by production pages/assets, so it was retained despite the directory name. Site social/map placeholders remain disabled pending owner-approved URLs.
- Reused the validated app URL helper in the development email-preview route; it remains guarded from production.
- Added production HTTPS URL validation, production HSTS, and opt-in search indexing. Preview deployments stay `noindex`; production must set `ALLOW_SEARCH_INDEXING=true`.
- Made product-image deletion failures visible to the admin instead of silently reporting success.
- Logged a sanitized sitemap catalog failure while preserving the static-route fallback.
- Removed the unused Stripe publishable-key placeholder from `.env.example` and documented the new safe email/indexing defaults.
- Updated the internal policy checklist to reflect that Stripe and PayPal adapters exist in code and that public payment statements need review against the deployed configuration.

## Prioritized launch blockers

### High

1. **Durable product-image storage is unresolved.** The upload route writes to `public/uploads/products` on the application filesystem. That is not durable shared storage on Vercel and can disappear between deployments or instances. Select and configure an object-storage provider, then migrate the upload/delete workflow before relying on admin uploads in production.
2. **Rotate administrator credentials.** The administrator password was exposed in an earlier development context. Treat it as compromised; rotate it and use a separate high-entropy production `ADMIN_SESSION_SECRET`.
3. **Reconcile payment behavior and public policy.** The code defaults to manual/pay-at-pickup but includes real Stripe and PayPal adapters. PayPal defaults to sandbox. Public policy copy currently says no live gateway exists in the site code. Confirm the production provider, credentials, webhook configuration, HTTPS return URL, and end-to-end payment/refund behavior; obtain approval for any required policy-copy correction before enabling online payments.
4. **Verify real email delivery before launch.** Production sender/provider credentials and SPF, DKIM, and DMARC records were not inspected or tested. Keep `EMAIL_DELIVERY_ENABLED=false` until a controlled test using an authorized test recipient is approved; do not use real customer addresses for sandbox testing.
5. **Obtain business and legal approvals.** Shipping destinations/prices, delivery estimates, returns/refunds, privacy/terms, collection arrangements, restaurant responsibility, and external booking URLs remain owner/legal decisions. See [policy-review-checklist.md](./policy-review-checklist.md).

### Medium

6. **Confirm deployment configuration.** Set `NEXT_PUBLIC_SITE_URL` to the canonical HTTPS origin. Set `ALLOW_SEARCH_INDEXING=true` only for production; leave it unset/false in preview and staging. Confirm HSTS and robots output on the deployed environments.
7. **Review external credential state.** Unused Cashfree-related local entries, `NOTIFY_EMAIL`, and the unused Stripe publishable key were removed after source search. Removing local entries does not revoke credentials provisioned with external services; revoke or rotate any active Cashfree credentials at the provider.
8. **Resolve remaining content placeholders.** Social and map links in site configuration remain disabled placeholders. Supply accurate owner-approved URLs before enabling those destinations.
9. **Plan residual browser/security checks.** CSP still allows inline scripts and styles to support the current Next.js rendering setup. Review whether a nonce-based policy is feasible separately. No production browser, accessibility, performance, or Lighthouse audit was run.
10. **Verify operational controls.** Production database access restrictions, backup/restore, monitoring, alerting, DNS/SSL, and incident procedures remain unverified.

## Readiness basis

The 5/10 score is a conservative engineering judgment, not a formal standard. Source correctness and automated validation are strong; launch readiness is held back by unresolved storage, credential, policy, payment, email, and deployment-environment gates. Unknown production settings are not counted as passed.

## Validation performed

- `npm test` — 111 tests passed across 25 test files.
- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm run build` — passed.
- `npm audit` — 0 vulnerabilities reported.
- `git diff --check` — passed.

## Audit limitations

No production deployment, live database records, production environment values, DNS/email authentication records, live payment transaction, or deployed browser session was inspected. No email was sent to an external recipient. No production data was changed. The build used the local environment, but secret values were not displayed or included in this report.
