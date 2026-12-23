# Staynest

Staynest is a full-stack stay-booking marketplace built with React, Express, and PostgreSQL.

**USP:** Trip Fit translates a guest's natural-language trip plan into explicit needs, then re-ranks the existing search results using listing evidence and price. Unknown amenities stay unknown; the app does not invent a match or make guests repeat their destination, dates, or party size.

## Highlights

- Search and browse stays, check date availability, book trips, and save favourites.
- Guest, host, and admin roles with JWT authentication and host listing management.
- Trip Fit quick filters and natural-language matching with transparent match breakdowns.
- Post-checkout reviews with star ratings and optional photos; each booking can be reviewed once.
- Image uploads through Cloudinary and AI-assisted summaries of genuine written reviews.

## Architecture

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
~~~mermaid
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
~~~

The API and database initialize on server startup. For the component-level view, see [the detailed architecture diagram](.github/modernize/assessment/engines/facts/architecture-diagram.md).

## Stack

| Area | Technology |
|---|---|
| Client | React 19, Vite 8, Tailwind CSS 4 |
| API | Node.js 20.19+, Express 4 |
| Database | PostgreSQL, accessed with `pg` |
| Images | Cloudinary |
| AI | Groq Chat Completions API |

## Run locally

Requirements: Node.js 20.19+, npm, PostgreSQL, and a Cloudinary account. Groq is needed for free-text Trip Fit and review summaries; quick-filter chips work without it.

1. Create a database: `createdb staynest`
2. Configure `server/.env` from `server/.env.example` with `DATABASE_URL`, `JWT_SECRET`, `CLIENT_URL`, Cloudinary credentials, and optionally `GROQ_API_KEY`.
3. In one terminal:

   ```bash
   cd server
   npm install
   npm run dev
   ```

4. In another terminal:

   ```bash
   cd client
   npm install
   npm run dev
   ```

Open `http://localhost:5173`; the API health check is `http://localhost:5001/api/health`.

To import an existing MongoDB dataset, configure `MONGO_SOURCE_URI` and Cloudinary, back up the source, then run `cd server && npm run migrate:mongo`. The migration reads MongoDB and writes to PostgreSQL.

## Demo data

`cd server && npm run seed` creates the demo host, guest, and Garden Villa listing. To add four fictional, clearly labeled review examples to the known demo listings only, run `cd server && npm run seed:demo-reviews`. These examples have no photos, are not verified guest feedback, and are excluded from AI review summaries. Do not seed demo content into production or real listings.

| Demo role | Email | Password |
|---|---|---|
| Host | `host@example.com` | `password123` |
| Guest | `guest@example.com` | `password123` |

## Tests

```bash
cd server && npm test
cd client && node --test src/utils/tripFit.test.js && npm run build
```

## Interview talking points

- **Product differentiator:** free-text trip intent becomes transparent, evidence-based ranking without restarting the search.
- **Trust:** missing listing details are shown as unknown, not guessed; review submission requires the guest's own eligible booking and is limited to one review per booking.
- **Engineering trade-off:** AI interprets intent and summarizes written feedback; deterministic application logic controls ranking and booking eligibility.
- **Data boundaries:** PostgreSQL stores marketplace data, Cloudinary stores images, and AI credentials remain server-side.

## Project layout

- `client/src/pages` and `client/src/components`: search, listing, booking, dashboard, and review experiences.
- `server/src/routes`, `controllers`, and `services`: REST endpoints and business logic.
- `server/src/config/db.js`: PostgreSQL schema initialization and transactions.
- `server/scripts`: MongoDB import and demo listing utilities.

Never commit `.env` files or expose database, Cloudinary, JWT, or AI credentials in frontend variables.
