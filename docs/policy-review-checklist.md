# Policy publication review

Internal checklist only. This file is not part of the public website. The policy pages are implemented, but these business and legal items need owner confirmation before they are treated as approved or final.

## Privacy and website operation

- Confirm the effective date and have the business review the privacy wording.
- Recheck the deployed site for analytics, advertising tags, embedded services and any cookie-consent obligations; the current source includes Google Maps embeds, cart local storage and an administrator authentication cookie, but no analytics or advertising tags were found.
- Confirm service-provider and data-retention descriptions against the production hosting, database and email configuration.
- Confirm whether any registered legal entity name should be added. None is stated in the public copy.

## Merchandise orders and shipping

- Confirm supported destinations. The checkout accepts a country field, but worldwide fulfilment is not established by that interface.
- Confirm shipping prices and eligibility. Current checkout code displays free delivery for qualifying Miami, Florida ZIP codes and $8 standard / $12 priority elsewhere; approve, correct or remove those public checkout figures before publication.
- Confirm order processing times, delivery estimates, carrier/dispatch process and whether tracking is available for each shipment.
- Confirm responsibility for customs duties, import taxes and other destination charges.
- Approve or replace the proposed seven-day return window; confirm return eligibility, exclusions, proof-of-purchase requirements and the process for damaged, defective or incorrect items.
- Confirm refund and exchange conditions, refund method/timing and who pays return shipping, subject to applicable consumer law.
- Confirm collection-at-the-dock arrangements, including any collection window or hold period.

## Payments, bookings and legal review

- Confirm the production payment setup. The code defaults to manual/pay-at-pickup but also contains Stripe and PayPal payment adapters selected by server configuration; PayPal defaults to sandbox. The current public policy copy says no live gateway exists in the site code, so review and approve that copy against the actual production configuration before enabling online payments.
- Verify the production payment provider, credentials, webhook delivery/signature configuration, HTTPS return URL, and an end-to-end payment/refund test. Do not assume the default provider reflects the deployed environment.
- Confirm that the ResNexus and Dockwa URLs remain correct for the live property/account. The currently configured URLs were checked in `src/config/site.ts`.
- Confirm who operates the restaurant and handles reservations; public copy deliberately does not state that Exuma Yacht Club manages them.
- Have qualified counsel review the terms, privacy and consumer-facing return language, including any applicable jurisdiction and non-waivable rights. No governing law or legal approval is claimed in the public copy.

## Launch operations

- Rotate the administrator password because it was exposed in an earlier development context; use a unique production password and a separate high-entropy `ADMIN_SESSION_SECRET`.
- Configure `NEXT_PUBLIC_SITE_URL` as the canonical HTTPS production origin, set `ALLOW_SEARCH_INDEXING=true` only in production, and confirm the production deployment emits HSTS and allows indexing while preview/staging deployments remain `noindex`.
- Confirm email provider credentials and verified sender/DNS records (SPF, DKIM and DMARC). Keep `EMAIL_DELIVERY_ENABLED=false` until a controlled production test to an authorized recipient is approved. Keep `ALLOW_NONPRODUCTION_EMAILS=false` except for explicitly controlled local testing; preview deployments block delivery.
- Choose and configure durable object storage for product image uploads before deploying to serverless hosting. The current upload route writes to the app's local `public/uploads/products` directory, which is not durable shared storage on Vercel.
- Unused Cashfree-related entries, `NOTIFY_EMAIL`, and the unused Stripe publishable-key entry were removed from the local environment file after confirming there are no source references. If any Cashfree credentials were provisioned with the provider, revoke or rotate them there; removing local entries does not revoke external credentials.
- Verify production backups and restore procedures, database/network restrictions, monitoring, and staging/production browser, accessibility, performance and Lighthouse checks. These were not validated in this local audit.