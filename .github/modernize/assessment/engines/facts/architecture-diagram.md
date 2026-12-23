# Architecture Diagram

Staynest is a React single-page application backed by an Express REST API. PostgreSQL stores marketplace data, while Cloudinary and Groq provide image storage and AI capabilities.

## Application Architecture

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
~~~mermaid
flowchart TD
    subgraph ClientLayer["Client layer"]
        Browser["React and Vite SPA"]
        Axios["Axios API client"]
    end
    subgraph ApiLayer["API layer"]
        Routes["Express route modules"]
        Middleware["JWT, CORS, and upload middleware"]
        Controllers["REST controllers"]
        Services["Business services"]
        GroqClient["Shared Groq client"]
    end
    subgraph DataLayer["Data layer"]
        PgPool["PostgreSQL pool"]
        PgDb[("PostgreSQL")]
    end
    subgraph ExternalLayer["External services"]
        ImageStore["Cloudinary"]
        GroqApi["Groq Chat Completions"]
    end

    Browser -->|"page interactions"| Axios
    Axios -->|"JSON and multipart HTTP"| Routes
    Routes --> Middleware
    Middleware --> Controllers
    Routes --> Controllers
    Controllers --> Services
    Services -->|"SQL queries and transactions"| PgPool
    PgPool -->|"database operations"| PgDb
    Services -->|"image upload and deletion"| ImageStore
    Services --> GroqClient
    GroqClient -->|"AI requests"| GroqApi
~~~

### Technology Stack Summary

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Client | React | 19 | Search, listing, booking, and dashboard UI |
| Client tooling | Vite | 8 | Development server and production build |
| API | Node.js and Express | Node 20.19+; Express 4 | REST endpoints and business logic |
| Data access | PostgreSQL and `pg` | PostgreSQL 14+; `pg` 8 | Relational persistence and transactions |
| Image storage | Cloudinary | SDK 2 | Listing and review photo storage |
| AI integration | Groq Chat Completions API | Configured model | Trip Fit extraction and review summaries |

### Data Storage & External Services

PostgreSQL is the system of record for users, listings, bookings, reviews, and favourites. Cloudinary stores listing and review images. Groq is called server-side for natural-language preference extraction, selected match explanations, and summaries of genuine written reviews. There is no cache or message broker.

### Key Architectural Decisions

- AI parses or summarizes text; application code handles deterministic ranking and booking-review eligibility.
- Review writes use PostgreSQL transactions and a unique booking constraint to prevent duplicate reviews.
- Upload validation and credentials stay on the server; clients receive image URLs rather than provider secrets.

## Component Relationships

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
~~~mermaid
flowchart LR
    subgraph PresentationLayer["Presentation"]
        cPages["React pages"]
        cWidgets["Listing and booking components"]
        cHttp["Axios API client"]
    end
    subgraph ApiLayer2["API business logic"]
        cRoutes["Express routes"]
        cControllers["Auth, listing, booking, review, and Trip Fit controllers"]
        cServices["Trip Fit, review summary, and image services"]
    end
    subgraph DataLayer2["Data access"]
        cDbConfig["PostgreSQL pool and transaction helper"]
        cPostgres[("PostgreSQL")]
    end
    subgraph CrossCutting["Cross-cutting"]
        cAuth["JWT authentication"]
        cUpload["Multer image validation"]
        cHttpMiddleware["CORS and request parsing"]
    end

    cPages -->|"renders routes"| cWidgets
    cWidgets -->|"calls API"| cHttp
    cHttp -->|"HTTP requests"| cRoutes
    cRoutes -->|"dispatches"| cControllers
    cControllers -->|"uses"| cServices
    cServices -->|"queries and transactions"| cDbConfig
    cDbConfig -->|"SQL"| cPostgres
    cAuth -.->|"protects private endpoints"| cRoutes
    cUpload -.->|"validates multipart images"| cRoutes
    cHttpMiddleware -.->|"handles requests"| cRoutes
~~~

### Component Inventory

| Component | Layer | Type | Responsibility |
|---|---|---|---|
| React pages | Presentation | Pages | Route-level search, listing, booking, and dashboard views |
| Listing and booking components | Presentation | Components | Search controls, listing details, review display, and forms |
| Axios API client | Presentation | HTTP client | Sends API requests and attaches the session token |
| Express routes | API | Routes | Maps HTTP paths to controller handlers |
| REST controllers | API | Controllers | Validates requests and coordinates feature behavior |
| Trip Fit, review summary, and image services | API | Services | Encapsulates matching, AI summarization, and image storage operations |
| JWT authentication | Cross-cutting | Middleware | Authenticates protected API requests |
| Multer image validation | Cross-cutting | Middleware | Validates uploaded image type, count, and size |
| CORS and request parsing | Cross-cutting | Middleware | Restricts browser origins and parses request bodies |
| PostgreSQL pool and transaction helper | Data access | Database utility | Executes queries and coordinates transactions |
