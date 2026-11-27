# Exuma Yacht Club

Next.js App Router site for the Exuma Yacht Club resort, marina, shop, and admin tools. The application uses TypeScript, MongoDB, and server-rendered pages with client components for interactive flows.

## Requirements

- Node.js 20.9 or newer
- npm
- A MongoDB database for catalog, orders, inquiries, site settings, and rate limits

## Local Setup

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Set the values in `.env.local` before using database-backed routes. Keep this file private; it is ignored by Git. The admin login requires `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET`. `MONGODB_DB` is optional and defaults to `exuma_yacht_club`.

## Environment Variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string. |
| `MONGODB_DB` | Database name; defaults to `exuma_yacht_club`. |
| `ADMIN_PASSWORD` | Initial/fallback admin password. Use a long random value. |
| `ADMIN_SESSION_SECRET` | Secret used to sign the admin session cookie. |
| `EMAIL_PROVIDER` | `smtp` or `resend`; Resend is selected when unset. |
| `EMAIL_FROM` | Verified sender address for email delivery. |
| `RESEND_API_KEY` | Resend API key when using Resend. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` | SMTP connection settings when using SMTP. |
| Admin Settings notification recipients | Inquiry and order recipients are configured in the database-backed admin settings. |
| `PAYMENT_PROVIDER` | `manual`, `paypal`, or `stripe`; defaults to `manual`. |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | Server-side PayPal REST API credentials. Never expose these to the browser. |
| `PAYPAL_ENVIRONMENT` | `sandbox` (default) or `live`; use sandbox credentials with `sandbox`. |
| `GOOGLE_MAPS_API_KEY` | Server-side Google Maps Geocoding API key. Required to verify Miami Beach delivery addresses. |
| `WAREHOUSE_LATITUDE`, `WAREHOUSE_LONGITUDE` | Private server-side coordinates used only for delivery distance calculations. |
| `FREE_DELIVERY_RADIUS_MILES` | Server-side complimentary delivery radius; set to `3`. |
| `ALLOW_SEARCH_INDEXING` | Must remain `false` until launch approval; indexing also requires a production Vercel deployment. |
| `COOKIE_CONSENT_MAX_AGE_DAYS` | Optional saved-consent lifetime in days; defaults to 183 days (approximately six months), with a maximum of 730 days. |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | Optional owner-provided Search Console / Bing verification tokens. |
| `NEXT_PUBLIC_GA4_MEASUREMENT_ID`, `NEXT_PUBLIC_ANALYTICS_ENABLED` | Optional GA4 setup; analytics stays off unless explicitly enabled in approved production. |

Never commit real credentials. `.env.example` contains placeholders only.

PayPal checkout uses the PayPal JavaScript SDK buttons for approval and server-side REST endpoints to create and capture orders. The server verifies the order access token, stored PayPal order ID, captured amount, and currency before marking payment as paid. Set `PAYMENT_PROVIDER="paypal"` and configure `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENVIRONMENT="sandbox"`, and `NEXT_PUBLIC_SITE_URL` in the ignored `.env.local`; only the public client ID is passed to the browser. Restart Next.js after changing environment variables. Configure PayPal sandbox buyer and business accounts in the PayPal developer dashboard for end-to-end testing.

Local delivery uses a server-side Google Maps Geocoding API request and a straight-line Haversine radius (not driving distance). Set the private warehouse coordinates, Google API key, and radius only in the server environment; do not use `NEXT_PUBLIC_` prefixes. Missing or invalid configuration disables complimentary delivery. Eligible addresses receive only free local delivery; other US addresses receive configured USPS methods. Non-US addresses receive only configured international methods, and checkout is unavailable when no international method is enabled.

For local development, set these in the ignored `.env.local` file and restart Next.js:

```dotenv
WAREHOUSE_LATITUDE="<private latitude>"
WAREHOUSE_LONGITUDE="<private longitude>"
FREE_DELIVERY_RADIUS_MILES=3
GOOGLE_MAPS_API_KEY="<server-side Google Geocoding API key>"
```

Use the precise internal coordinates; do not put the warehouse address or coordinates in source code, admin settings, or any `NEXT_PUBLIC_` variable. Enable the Google Maps Geocoding API and billing for the key, restrict it to the Geocoding API and server-side use (not HTTP referrers), and set the same values as private environment secrets in production before redeploying.

## Commands

```powershell
npm run dev
npm test
npm run lint
npm run typecheck
npm run build
npm start
```

`npm test` runs the Vitest regression suite for order authorization, payment guards, inventory, and database initialization.

## Project Layout

- `src/app/` contains public pages, admin pages, route handlers, and framework metadata routes.
- `src/components/` contains shared UI and interactive client components.
- `src/db/` contains MongoDB connection/repository operations and persisted document types.
- `src/lib/` contains business rules and integrations such as email, payments, shipping, receipts, and authentication.
- `src/data/`, `src/content/`, and `src/config/` contain static content and site configuration.
- `public/` contains static assets and uploaded product images.

## Production Notes

- Demo payments are accepted only outside production. The current payment adapter records manual orders as unpaid; integrate and verify a real payment provider before accepting online payments.
- Customer order pages and receipt delivery require an order-specific HttpOnly credential or an authenticated admin session. Customers who lose their checkout cookie can verify with a one-time code sent to the original order email.
- Admin product image uploads are stored in MongoDB's `product_images` collection and served through an authenticated upload workflow and public image route. Back up the database and verify the configured MongoDB deployment's capacity and retention.
- Search indexing is disabled by default. Enable `ALLOW_SEARCH_INDEXING=true` only on the approved Vercel production deployment; preview deployments remain `noindex`. Do not add verification tokens or a GA4 measurement ID until supplied by the site owner.
- Cookie preferences are stored in the first-party, HttpOnly `eyc_cookie_consent` cookie. Optional Google Analytics loads only after analytics consent, and embedded Google Maps load only after functional consent. The footer's Cookie Preferences control reopens the preference center.
- The sitemap includes active products from MongoDB and public static routes. Confirm the production sitemap, canonical URLs, security headers, and Search Console / Bing setup after launch approval. Open Graph and Twitter cards share one social image to avoid duplicate assets.
- Configure all required environment variables in the deployment platform, run `npm run build`, and deploy with a Node.js-compatible Next.js host. Do not deploy `.env.local`.