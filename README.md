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

**For hosts and admins**
- Manage listings as a host.
- Separate guest, host and admin roles, secured with JWT authentication.

**Platform**
- Image uploads to Cloudinary.
- AI-assisted summaries of genuine written reviews.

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
| API | Node.js 20.19+, Express 4 |
| Database | PostgreSQL, accessed with `pg` |
| Images | Cloudinary |
| AI | Groq Chat Completions API |

## ⚙️ Getting started

### Prerequisites

- Node.js 20.19+ and npm
- PostgreSQL
- A Cloudinary account
- A Groq API key for free-text Trip Fit and review summaries (quick filters work without it)

### 1. Create the database

```bash
createdb staynest
```

### 2. Configure environment variables

Copy `server/.env.example` to `server/.env` and fill in:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret used to sign tokens |
| `CLIENT_URL` | Address of the frontend |
| Cloudinary credentials | Image uploads (names are in `.env.example`) |
| `GROQ_API_KEY` | Optional, enables AI features |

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

Sample reviews have no photos, are not verified guest feedback, and are excluded from AI review summaries. Never seed demo content into production or real listings.

| Role | Email (local demo only) | Password |
|---|---|---|
| Host | `host@example.com` | `password123` |
| Guest | `guest@example.com` | `password123` |

## ✅ Testing

```bash
(cd server && npm test)
(cd client && node --test src/utils/tripFit.test.js && npm run build)
```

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
