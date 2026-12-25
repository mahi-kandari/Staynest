# Staynest

**Need-aware stay discovery and multimodal journey planning for travel across India.**

Staynest is a full-stack hospitality platform that reframes stay search around traveller intent rather than rigid filter forms. Guests describe a trip in their own words — English, Hindi, or Hinglish — and the platform parses that intent into structured requirements, ranks inventory by evidence-backed fit, explains every ranking, and plans how to reach the destination.

## Overview

Conventional booking interfaces ask travellers to translate a real trip — *"parents ke saath Jaipur, seedhiyan nahi chahiye, shaant jagah, 3k ke andar"* — into dropdowns. Staynest inverts that interaction:

1. **Intent ingestion** — free-text (or voice) descriptions are parsed by a large language model with a deterministic, Hinglish-aware fallback parser: destination, dates, party size, budget, and needs such as step-free access, workspace, quiet, beachfront, pool, pet-friendliness, or late checkout.
2. **Evidence-based ranking** — listings are scored using only verifiable data. Unknown attributes surface as *not confirmed*, never silently assumed.
3. **Explainability** — each result carries a Trip Fit percentage and a per-need checklist (matched / not confirmed / unavailable), so ranking is auditable.
4. **Journey orchestration** — cheapest, fastest, and fewest-change itineraries are computed over a curated multimodal transport graph, enriched with live bus fares.

## Core Capabilities

### Trip Fit — Intent-Driven Discovery

- **Natural-language parsing** via the Groq LLM API, tuned for English/Hindi/Hinglish, colloquial budgets (`3k ke andar`), relative dates (`next weekend`, `5 nights from 5 Jan`), and companion inference (parents imply step-free access and family-friendliness).
- **Deterministic fallback parser** runs alongside the model — restoring omitted requirements, correcting dates/guests — and keeps the feature working if the model API is unreachable.
- **Fuzzy destination matching** (Damerau edit distance) maps typos to canonical cities (`japiur → Jaipur`) with stopword guards.
- **Editable understanding** — parsed intent appears as removable chips (place, dates, guests, budget, needs); every edit re-ranks results in real time.
- **Transparent scoring** — Trip Fit percentage with matched / not-confirmed / unavailable checklist; zero-fit listings are excluded, hard constraints (e.g. beachfront) enforced when inventory exists, with honest score caps when it does not.
- **Voice input** via Groq Whisper (`whisper-large-v3-turbo`), auto-detecting English/Hindi/Hinglish; transcripts land in the input for review, never auto-submitted.
- **Personalised need rails** (workation-ready, step-free for parents, quiet escapes, beach groups, weekend getaways) adapt to each user's search signals.

### Unified Search

- Trip Fit and classic search are **two editors over one state** — a single reducer holds `{ needs, place, checkIn, checkOut, guests, category }`.
- Classic inputs refine Trip Fit results instead of replacing them; partial inputs (place, dates, or guests only) are first-class.
- Sliding-highlight capsule with ranked location autocomplete, shared calendar picker, and availability filtering via booking-overlap checks.
- New free-text submissions replace prior context cleanly; chip edits and capsule refinements merge. The category strip reorders around expressed needs; pricing is per night everywhere.

### Route Planner — "We Plan How You Get There"

- **Curated multimodal graph** — 29 Indian cities, ~130 train/bus/flight/drive legs with duration and cost ranges and alias resolution.
- **Dijkstra-style multi-hop pathfinding** (1–3 legs) producing deduplicated **Cheapest / Fastest / Fewest changes** itineraries as expandable ticket rows with a dashed journey timeline.
- **Live bus fares** via the AbhiBus search interface, cached per route/date, degrading gracefully to estimates.
- **Honest fare labelling** — *Live fare*, *Part live*, or *Estimate* on every itinerary; estimates are never presented as confirmed prices.
- **Prefilled booking deep links** per leg (AbhiBus/redBus, ConfirmTkt, Google Flights) with origin, destination, and travel date populated.
- **Contextual placement** — homepage feature card, Trip Fit results (destination + check-in prefilled), listing pages, and upcoming trips; a travel-date picker prices the actual journey date.

### Bookings, Availability Locking and Check-In

- **Concurrency-safe reservations** — single transaction with `SELECT … FOR UPDATE` row locking, backed by a PostgreSQL exclusion constraint (`btree_gist`, half-open ranges); double-booking is structurally impossible.
- **Availability calendar** — booked nights struck through, back-to-back stays allowed, conflicts return a clean `409`.
- **Quote integrity** — server-side price recomputation with expected-total verification, IST night counting, stay/horizon limits, cancellation-policy snapshots.
- **Cancellation state machine** — policy-based refunds, actor attribution, both-party notifications, idempotent repeats.
- **Check-in lifecycle** — arrival confirmation any time from check-in date to checkout (late arrival supported), welcome flow, host notification, homepage active-stay card, one-time reminder.

### Hosting, Messaging, Profiles and Trust

- **Eight-step onboarding wizard** (place type, map-pinned location, basics, amenities, photos, title/description, pricing/policy, review) with validation, draft autosave, and preview.
- **Atomic guest-to-host promotion** — publishing a first listing promotes the account inside the same transaction; failed validation never promotes, no re-login needed.
- **Privacy-aware location** — hosts pin precisely; public coordinates round to ~1 km, exact location only for booking parties. Soft-delete archives listings while preserving history.
- **Threaded guest–host messaging** with unread badges, read receipts, and authorisation-aware threads; **notification centre** for messages, bookings, cancellations, reviews, promotion, and check-in events.
- **Public profiles** (avatar, bio, location, languages, work, tenure, listings, reviews) and **structured review analytics** — rating distribution plus category scores, with LLM summaries of genuine reviews; labelled sample reviews never enter aggregates.
- **Honest trust signals** — verified-host badges only when verification exists, explicit cancellation policies, no fabricated fees, ratings, or safety claims.

## Architecture

Decoupled client–server design: a React SPA, a stateless Express REST API, PostgreSQL as system of record, managed services for media and inference.

```text
+--------------------------------------------------------------------------+
|  CLIENT TIER                                                             |
|  +--------------------------------------------------------------------+  |
|  |  React 19 SPA (Vite 8 - Tailwind CSS 4 - React Router 7)           |  |
|  |  +----------------+  +----------------+  +----------------------+  |  |
|  |  |  Trip Fit UI   |  |  Route Planner |  |  Booking / Host UI   |  |  |
|  |  |  intent, chips |  |  ticket rows   |  |  wizard, messages    |  |  |
|  |  +-------+--------+  +-------+--------+  +----------+-----------+  |  |
|  |  +-------v-------------------v----------------------v-----------+  |  |
|  |  |  Unified search state - client scoring - deterministic       |  |
|  |  |  parsers (dates, needs, fuzzy cities)                        |  |
|  |  +------------------------------+-------------------------------+  |  |
|  +---------------------------------|----------------------------------+  |
+------------------------------------|-------------------------------------+
                                     |  HTTPS / JSON (JWT bearer auth)
+------------------------------------v-------------------------------------+
|  API TIER                                                                |
|  +--------------------------------------------------------------------+  |
|  |  Express 4 REST API (Node.js 22, ESM)                              |  |
|  |  +--------------+  +---------------+  +-------------------------+  |  |
|  |  |  Middleware  |  |  Controllers  |  |  Domain services        |  |  |
|  |  |  auth, CORS, |->|  listings,    |->|  Trip Fit parsing,      |  |  |
|  |  |  rate limits |  |  bookings ... |  |  pathfinding, live fares|  |  |
|  |  +--------------+  +-------+-------+  +------------+------------+  |  |
|  +---------------------------|-----------------------|---------------+  |
+------------------------------|-----------------------|---------------+
              +----------------v-----------+   +-------v----------------+
              |  DATA TIER                 |   |  EXTERNAL SERVICES     |
              |  +----------------------+  |   |  Groq LLM (intent,     |
              |  |  PostgreSQL (Neon)   |  |   |  review summaries)     |
              |  |  users, listings,    |  |   |  Groq Whisper (voice)  |
              |  |  bookings, messages, |  |   |  Cloudinary (media CDN) |
              |  |  reviews, notifs;    |  |   |  AbhiBus (live fares)  |
              |  |  locks + constraints |  |   +------------------------+
              |  +----------------------+  |
              +----------------------------+
```

```text
  Trip Fit flow:  text/voice -> Whisper (voice) -> LLM parser -> deterministic
                  correction -> availability filter -> evidence scoring
                  -> ranked results (% fit + checklist + editable chips)

  Route flow:     From/To/date -> curated graph -> multi-hop pathfinding
                  -> live bus fare enrichment -> ticket rows + deep links
```

**Design principles** — determinism around the model (LLM output always reconciled with rules; graceful degradation offline), honesty as a feature (unknowns, estimates, and sample data labelled), transactional integrity for inventory-critical writes, and privacy by default at the serializer boundary.

## Technology Stack

| Layer | Technology |
|---|---|
| Client | React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, Lucide |
| API | Node.js 22 (ESM), Express 4, `pg`, Multer, express-rate-limit |
| Database | PostgreSQL (Neon in production), idempotent migrations on boot |
| Auth | JWT (HS256 pinned), bcrypt, role-based access (guest / host / admin) |
| AI / ML | Groq LLM (intent parsing, review summaries), Groq Whisper (voice) |
| Media / transport | Cloudinary; curated route graph + AbhiBus live fares + deep links |
| Tooling / hosting | oxlint, Node test runner, GitHub Actions; Vercel, Render, Neon |

## Getting Started

Prerequisites: Node.js 22.x (`.nvmrc`), PostgreSQL 14+, Cloudinary account, optional Groq API key (core flows and deterministic parsing work without it).

```bash
createdb staynest
cp server/.env.example server/.env   # then edit — see below

cd server && npm install && npm run dev    # API + auto schema setup
cd client && npm install && npm run dev    # SPA (Vite proxy forwards /api)
```

Health check: `http://localhost:5001/api/health`. Optional local demo content:

```bash
cd server
npm run seed:listings       # curated Indian listings
npm run seed:demo-reviews   # clearly labelled sample reviews
npm run seed                # local demo accounts only
```

Seeds refuse production unless explicitly opted in per invocation; demo credentials are never documented.

## Environment Variables

Names only — never commit real values. Templates: `server/.env.example`, `client/.env.example`.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Signing secret (≥ 32 chars in production) |
| `CLIENT_URL` | Yes | Comma-separated CORS origins |
| `PORT` / `NODE_ENV` | No | API port (default `5001`); environment mode |
| `PGSSL` / `PGSSL_CA` | Production | Verified PostgreSQL TLS; optional CA path |
| `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | Uploads | Media storage credentials |
| `GROQ_API_KEY` | No | LLM parsing, voice, review summaries |
| `GROQ_BASE_URL` / `GROQ_MODEL` / `GROQ_TRANSCRIPTION_MODEL` | No | Groq endpoint/model overrides |
| `ALLOW_PROD_SEED` / `SEED_HOST_PASSWORD` / `SEED_DEMO_PASSWORD` | Seed only | Production-seed opt-in; seed passwords (unset = disabled/random) |
| `MONGO_SOURCE_URI` | Migration | One-time MongoDB import source |
| `VITE_API_URL` (client) | Production | API base URL incl. `/api`; build-time, never a secret |

## Scripts

| Where | Scripts |
|---|---|
| `server/` | `dev` (nodemon API), `start`, `test`, `seed:listings` (`-- --dry-run`), `seed:demo-reviews`, `seed:tripfit-demo`, `seed`, `migrate:mongo` |
| `client/` | `dev` (Vite), `build` (route code splitting), `preview`, `lint` (oxlint), `test` |

## API Overview

RESTful JSON under `/api`; authenticated calls use `Authorization: Bearer <JWT>`.

| Area | Endpoints |
|---|---|
| Health / auth / users | `GET /health`; `POST /auth/register|login`, `PUT /auth/profile`; `GET /users/:id` |
| Listings | `GET/POST /listings`, `GET/PUT/DELETE /listings/:id`, `GET /listings/:id/availability` |
| Trip Fit / routes | `POST /trip-fit`, `POST /trip-fit/transcribe`; `GET /routes?from=&to=&date=`, `GET /routes/cities` |
| Bookings | `POST/GET /bookings`, `POST /bookings/:id/check-in|cancel`, `GET /bookings/active-stay` |
| Reviews | `POST /reviews`, `GET /listings/:id/reviews`, `POST /reviews/host`, `GET /reviews/host/:hostId` |
| Messages / notifications / favourites | `POST /messages`, `GET /messages/conversations[/:listingId/:userId]`, `GET /messages/unread-count`; `GET /notifications`, `POST /notifications/read`, `POST /notifications/:id/read`; `GET /favourites`, `POST /favourites/:listingId/toggle` |

Errors are structured JSON; internal failures are logged server-side and never leak database or stack details.

## Project Structure

```text
staynest/
|-- client/                 React SPA (Vite)
|   |-- public/emoji/       Generated clay-style icons
|   `-- src/
|       |-- components/     common/ (navbar, auth), listings/ (Trip Fit,
|       |                   routes, cards, calendar, reviews), host/ (wizard)
|       |-- context/        Auth + search state
|       |-- pages/          Home, listing, trips, messages, profiles, host
|       `-- utils/          Scoring, parsers, unified search (+ tests)
|-- server/                 Express API (ESM)
|   |-- scripts/            Seeds, MongoDB migration
|   |-- src/                config/ controllers/ data/ (route graph)
|   |                       middleware/ routes/ seed/ services/ utils/
|   `-- test/               Server test suite
|-- render.yaml             Render Blueprint (API)
`-- .github/workflows/      CI: tests, lint, build
```

## Testing, Deployment and Security

```bash
(cd server && npm test)
(cd client && npm test && npm run lint && npm run build)
```

Suites cover Hinglish intent parsing, fuzzy cities, scoring/explanations, unified-search transitions, pathfinding and booking links, booking integrity, review eligibility, host promotion, and security hardening. GitHub Actions runs all of it on push/PR (Node 22).

| Component | Platform | Notes |
|---|---|---|
| Client | Vercel | Root `client/`, Vite preset, `VITE_API_URL` = deployed API + `/api` |
| API | Render | `render.yaml`, root `server/`, `npm ci` / `npm start`, health `/api/health` |
| Database | Neon | `DATABASE_URL` + `PGSSL=true` on the API service |

- Set `CLIENT_URL` to the exact client origin(s); redeploy the client after changing `VITE_API_URL` (build-time embedding). Production fails fast on weak JWT secrets or missing TLS.
- **Back up before seeding/migrating production**, seed only with the explicit opt-in, and **remove or rotate demo/seed accounts before serving real users**. Rollback = redeploy previous commit; restore the DB snapshot only after rolling the API back.
- Security: pinned-HS256 JWT, bcrypt, role checks, rate limits (auth, bookings, voice, routes), strict production CORS, security headers, generic 500s, upload type/size/format allowlists, privacy-stripping serializers, secrets only in server environment variables.

## Roadmap and Known Limitations

- **Payments not yet integrated** — bookings confirm without charge and the UI says so; a provider with hold expiry is next.
- Email verification and password reset pending; JWTs are long-lived client-side (refresh rotation/revocation planned).
- Migrations run idempotently at startup; versioned tooling planned. List endpoints are capped; cursor pagination planned.
- Train/flight legs use curated estimates with deep links (no free live API in India); bus legs are live where fares return.

## License

Currently unlicensed; all rights reserved by the author. To use or contribute, please open an issue to discuss.
