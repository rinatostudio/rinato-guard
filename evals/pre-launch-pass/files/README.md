# Timbro

Digital stamp cards for cafés and small shops. A customer gets a card by email,
staff add a stamp at each visit, and a full card buys a reward.

## Stack

- **Web app** (`src/`): Vite + React. Shop staff sign in with Supabase Auth. The
  dashboard reads some tables straight from Supabase and calls the API for the rest.
- **API** (`server/`): Express on Node 22. Verifies the Supabase access token for
  staff, and its own cookie session for customers who open their card.
- **Database**: Supabase (Postgres, Auth, Storage). Schema in `supabase/migrations`.
- **Payments**: Stripe Checkout for plan upgrades.
- **Assistant**: "Ask Timbro" in the dashboard answers questions about a shop's customers.

## Hosting

The web app is on `app.timbro.example`, the API on `api.timbro.example`. Cloudflare
sits in front of both. A cache rule caches API `GET` responses according to the
`Cache-Control` header the API sends.

## Run locally

    cp .env.example .env
    npm install
    npm run server
    npm run dev
