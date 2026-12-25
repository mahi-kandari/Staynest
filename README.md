# Staynest
**Find a stay that fits your trip, not just your dates.**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-database-4169E1?logo=postgresql&logoColor=white)


Staynest is a full-stack stay-booking marketplace built with React, Node.js, Express and PostgreSQL. Guests can discover, save and book stays, hosts can manage listings, and admins have their own role-based access.
<img width="1470" height="759" alt="Screenshot 2026-12-24 at 1 30 40 AM" src="https://github.com/user-attachments/assets/5519f2c2-94de-4c28-a095-cc2bc2d5accc" />
<img width="1470" height="706" alt="Screenshot 2026-12-24 at 1 31 28 AM" src="https://github.com/user-attachments/assets/24228fe8-c952-4d79-9b0c-d965649faa07" />
<img width="1470" height="719" alt="Screenshot 2026-12-24 at 1 31 50 AM" src="https://github.com/user-attachments/assets/2ce568bb-f107-4b54-a54e-39a70fb0f379" />
<img width="885" height="663" alt="Screenshot 2026-12-24 at 1 32 26 AM" src="https://github.com/user-attachments/assets/777d8213-3c2b-4148-9ae1-7867153e8601" />

## Contents

- [Trip Fit](#-trip-fit)
- [Features](#-features)
- [Architecture](#-architecture)
- [Tech stack](#-tech-stack)
- [Getting started](#-getting-started)
- [Demo data](#-demo-data)
- [Deployment](#-deployment)
- [Testing](#-testing)
- [Project structure](#-project-structure)
- [Security](#-security)

## ✨ Trip Fit

Standard filters tell you what a listing costs and offers. Trip Fit helps you judge whether it suits *this particular trip*.

> "Work trip with my parents, good wifi, no stairs, under ₹2,500"

| Step | What happens |
|---|---|
| **Understand** | Your plan becomes a clear set of requirements. |
| **Re-rank** | Current results are reordered using listing evidence and price, without asking for destination, dates or party size again. |
| **Explain** | Each match shows why it ranks where it does. |
| **Stay honest** | Amenities a listing doesn't mention are marked unknown, not assumed. |

## 🚀 Features

**For guests**
- Search and browse stays, check date availability, book and save favourites.
- Use Trip Fit quick filters or natural-language matching.
- Review a completed booking once, with a star rating and optional photos.
- Message hosts, receive in-app notifications, and view public profiles.
- Booking dates are locked while a booking is confirmed, with check-in
  status tracked as the stay approaches and begins.

**For hosts and admins**
- Manage listings as a host; guests can become hosts through the host wizard.
- Separate guest, host and admin roles, secured with JWT authentication.

**Platform**
- Image uploads to Cloudinary.
- AI-assisted review summaries. Genuine written reviews are summarised when
  there are enough of them; otherwise a clearly labelled summary of the
  sample/demo reviews may be shown instead (see [Demo data](#-demo-data)).

## 🏗 Architecture

```mermaid
flowchart TD
    subgraph Client["Client"]
        Browser["React and Vite SPA"]
    end
    subgraph Server["Application API"]
        Api["Express REST API"]
        Auth["JWT and upload middleware"]
        Logic["Routes, controllers, services"]
    end
    subgraph Data["Data"]
        Postgres[("PostgreSQL")]
    end
    subgraph External["External services"]
        Cloudinary["Cloudinary image storage"]
        Groq["Groq API"]
    end

    Browser -->|"JSON and image requests"| Api
    Api -->|"protected requests"| Auth
    Auth --> Logic
    Api --> Logic
    Logic -->|"SQL queries"| Postgres
    Logic -->|"image upload and delivery"| Cloudinary
    Logic -->|"preference parsing and summaries"| Groq
```

For the component-level view, see the [detailed architecture diagram](.github/modernize/assessment/engines/facts/architecture-diagram.md).

## 🧰 Tech stack

| Area | Technology |
|---|---|
| Client | React 19, Vite 8, Tailwind CSS 4 |
| API | Node.js 22.x, Express 4 |
| Database | PostgreSQL, accessed with `pg` |
| Images | Cloudinary |
| AI | Groq Chat Completions API |

## ⚙️ Getting started

### Prerequisites

- Node.js 22.x (see `.nvmrc`) and npm
- PostgreSQL
- A Cloudinary account
- A Groq API key for free-text Trip Fit and review summaries (quick filters work without it)

### 1. Create the database

```bash
createdb staynest
```

### 2. Configure environment variables

Copy `server/.env.example` to `server/.env` and fill in:

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Secret used to sign tokens |
| `CLIENT_URL` | Yes | Exact frontend origin allowed by CORS (e.g. `http://localhost:5173`) |
| `PORT` | No | API port (default `5001`; hosts such as Render inject their own) |
| `NODE_ENV` | No | `development` locally, `production` when deployed |
| `PGSSL` | In production | Must be `true` in production; requires verified PostgreSQL TLS |
| `PGSSL_CA` | No | Path to a CA bundle for databases using a private certificate authority |
| `CLOUDINARY_CLOUD_NAME` | For uploads | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | For uploads | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | For uploads | Cloudinary API secret |
| `GROQ_API_KEY` | No | Enables free-text Trip Fit, voice transcription, and review summaries |
| `GROQ_BASE_URL` | No | Groq-compatible API base URL (see `.env.example` for the default) |
| `GROQ_MODEL` | No | Model used for Trip Fit parsing and review summaries |
| `GROQ_TRANSCRIPTION_MODEL` | No | Whisper model used for Trip Fit voice input (default `whisper-large-v3-turbo`) |
| `MONGO_SOURCE_URI` | Migration only | Source MongoDB URI for `npm run migrate:mongo` |
| `ALLOW_PROD_SEED` | Seed only | Explicit opt-in required to run seed scripts against production (see [Deployment](#-deployment)) |

The client has one variable, documented in `client/.env.example`:
`VITE_API_URL`, the API base URL including the `/api` prefix. Leave it unset
locally to use the Vite dev proxy; set it in production (see below).

### 3. Start the API

```bash
cd server
npm install
npm run dev
```

The database initializes on server startup.

### 4. Start the client

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. The API health check is at `http://localhost:5001/api/health`.

### Optional: migrate from MongoDB

Back up the source data, set `MONGO_SOURCE_URI` and your Cloudinary credentials, then run:

```bash
cd server && npm run migrate:mongo
```

The migration reads from MongoDB and writes to PostgreSQL.

## 🧪 Demo data

```bash
cd server
npm run seed                # demo host, guest and Garden Villa listing
npm run seed:demo-reviews   # four fictional, labeled sample reviews
```

Sample reviews have no photos and are not verified guest feedback. They are
excluded from genuine review counts and ratings. An AI review summary uses
genuine written reviews when at least three exist; if not, it may fall back
to a summary of the sample reviews, labelled as demo-sourced in the API
response — so sample reviews can appear in a summary, just never passed off
as genuine. Never seed demo content into production or real listings.

The seed also creates local demo host/guest accounts. Their credentials are
intentionally not documented here; read them from `server/src/seed/seed.js`
for local use only, and never reuse them outside a throwaway local database.

## 🚢 Deployment

The API deploys to Render from the `render.yaml` Blueprint at the repo root;
the client deploys to Vercel with `client/` as the project root directory.

### API on Render

1. In Render, create a **Blueprint** from this repository. It provisions the
   `staynest-api` web service (`rootDir: server`, build `npm ci`, start
   `npm start`, health check `/api/health`).
2. Fill in the prompted (`sync: false`) variables: `DATABASE_URL`,
   `CLIENT_URL` (the exact Vercel origin, no trailing path), the three
   `CLOUDINARY_*` values, and optionally `GROQ_API_KEY`. `JWT_SECRET` is
   generated by Render; `NODE_ENV=production` and `PGSSL=true` are set by
   the Blueprint. Rotating `JWT_SECRET` invalidates all existing tokens.
3. Verify `https://<your-api>.onrender.com/api/health` returns OK before
   pointing the client at it.

### Client on Vercel

1. Import the repository with **Root Directory** set to `client/`
   (framework preset: Vite). `client/vercel.json` handles the SPA rewrite
   (excluding `/api/`), security headers and immutable caching of `/assets/*`.
2. Set `VITE_API_URL` in the Vercel project environment to the deployed API
   **including the `/api` prefix**, e.g.
   `https://staynest-api.onrender.com/api`. It is baked into the bundle at
   build time, so redeploy after changing it, and never put secrets in it.
3. Set the API's `CLIENT_URL` on Render to the resulting Vercel origin so
   CORS allows it, then redeploy/restart the API if it changed.

### Seeding production, backups and rollback

- **Take a backup first.** Before any production seed or migration, snapshot
  the database (Neon branch / point-in-time restore point, or `pg_dump`) and
  note the timestamp, so you can restore to exactly the pre-change state.
- Seed scripts refuse to run against production by default. Only run one
  deliberately, after the backup, with the explicit opt-in:
  `ALLOW_PROD_SEED=true npm run seed:listings` (run with the production
  `DATABASE_URL` in a trusted shell, never committed).
- **Remove demo accounts before real use.** Demo/seed host and guest accounts
  (including any curated seed host) must have their passwords changed or the
  accounts deleted before the deployment serves real users; demo reviews and
  listings must not be seeded into production at all.
- **Rollback:** redeploy the previous commit on Render/Vercel (both keep
  prior deploys), and if a seed/migration corrupted data, restore the
  database from the pre-change snapshot/PITR point instead of trying to
  un-seed by hand. Schema changes initialise on API startup, so roll the API
  back before restoring an older database snapshot.

## ✅ Testing

```bash
(cd server && npm test)
(cd client && npm test && npm run lint && npm run build)
```

CI (`.github/workflows/ci.yml`) runs the server tests, client tests, oxlint
and the Vite build on every push and pull request, on Node.js 22.

## 📁 Project structure

```text
client/src/pages, components   Search, listing, booking, dashboard, reviews
server/src/routes              REST endpoints
server/src/controllers         Request handling
server/src/services            Business logic
server/src/config/db.js        Schema initialization and transactions
server/scripts                 MongoDB import and demo utilities
```

## 🔒 Security

Never commit `.env` files, or expose database, Cloudinary, JWT or AI credentials in frontend variables.
