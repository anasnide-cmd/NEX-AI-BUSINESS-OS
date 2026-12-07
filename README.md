# NEX – AI Business Operating System

NEX helps small online sellers run their business from one dashboard. A merchant signs up, picks a niche preset, adds products, customers and orders, and publishes a public storefront. AI agents (Sales, Support, Marketing, Analyst) and an AI chat give advice based on the store's data.

## Features

- **Dashboard:** overview, products, customers, orders, analytics and payouts
- **Storefront builder:** a public store page at `/store/<businessId>`, with WhatsApp ordering and PayPal subscriptions
- **AI workforce and chat:** powered by Claude (Anthropic API), with a built-in fallback when no API key is set
- **Plans and billing:** merchant subscription plans through PayPal
- **Admin portal:** announcements, businesses, users, payouts and audit logs (founder account only)
- **Founder Fund:** a public supporter page at `/fund`

## Tech stack

- React 19, Vite 6, Tailwind CSS 4, React Router 7, Recharts
- Express server (`server.ts`) that serves the API and the built app on port 3000
- Firebase Authentication (email/password and Google) and Cloud Firestore
- Claude through the Anthropic SDK (`@anthropic-ai/sdk`)
- PayPal Subscriptions REST API

## Project layout

```
server.ts                   Express API (AI) and static hosting
server/                     PayPal plans, webhooks, storefront checkout, Firebase Admin
firestore.rules             Firestore security rules
firebase-applet-config.json Firebase web config (public values)
src/
  App.tsx                   Routes
  pages/                    Landing, auth, storefront, Founder Fund, dashboard pages
  components/               Shared UI
  contexts/                 Auth, theme and toast providers
  services/                 Firestore, auth, PayPal and Founder Fund helpers
  lib/                      Firebase setup, API helper, data loss prevention (DLP)
  constants/                Niche presets and the admin email
```

## Running locally

Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env   # then fill in the values below
npm run dev            # http://localhost:3000
```

| Variable | Needed for |
| --- | --- |
| `ANTHROPIC_API_KEY` | Real AI answers from Claude. Without it, the AI returns template text. |
| `ANTHROPIC_MODEL` | Optional. Claude model id, default `claude-opus-5-5` (use `claude-sonnet-5-5` for lower cost). |
| `APP_URL` | The app's public URL |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | Real PayPal calls. Without them, PayPal runs in demo mode and responses are marked `simulated`. |
| `PAYPAL_WEBHOOK_ID` | Verifying that webhook events really come from PayPal |
| `PAYPAL_MODE` | `sandbox` or `live` |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | Lets the server write to Firestore. Needed for plan upgrades, PayPal webhooks and storefront checkout. |
| `PAYPAL_PLAN_<PLAN>_<CYCLE>` | Real PayPal plan ids, for example `PAYPAL_PLAN_GROWTH_MONTHLY` |

### Payments

- **Plans:** the merchant approves a subscription in PayPal, then the server checks it with PayPal and activates the plan. The browser can't write plans (the Firestore rules block it).
- **Webhooks:** point a PayPal webhook at `/api/paypal/webhook` and set `PAYPAL_WEBHOOK_ID`. Renewals, cancellations, suspensions and refunds then update Firestore automatically.
- **Storefront checkout:** when PayPal keys and the service account are set, shoppers can pay with PayPal or card from the product page. Prices are read from Firestore on the server. Without them, the storefront offers WhatsApp ordering only.
- **Demo mode:** with no PayPal keys, plan checkout shows a sandbox shortcut button and responses are marked `simulated`.

## Building and deploying

```bash
npm run lint    # type check
npm run build   # builds the app into dist/ and bundles the server into dist/server.cjs
npm start       # runs the production server
```

The app was created in Google AI Studio and deploys to Cloud Run from there. Firestore rules are deployed separately, for example with `firebase deploy --only firestore:rules`.

## Security notes

- AI and PayPal API routes require a signed-in user. The browser sends a Firebase ID token through `authFetch` in `src/lib/api.ts`.
- The founder admin email is set in both `src/constants/admin.ts` and `firestore.rules`. Change both together.
