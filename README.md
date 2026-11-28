# Staynest  - MERN Stack Capstone Project 

A modern, full-featured **Accomodation Booking Platform** built with the **MERN Stack** (MongoDB, Express.js, React.js, Node.js). It provides end-to-end functionality for searching accommodations, filtering by categories, viewing detailed amenities and photos, booking stays with collision/availability detection, and managing host listings.

---
<img width="1470" height="713" alt="Screenshot 2026-11-22 at 3 02 25 PM" src="https://github.com/user-attachments/assets/b8e47f38-2eda-4625-b5db-544b02c1e23e" />
<img width="1470" height="799" alt="Screenshot 2026-11-22 at 3 02 34 PM" src="https://github.com/user-attachments/assets/9f6dddc7-31e3-4a37-b7a6-5c2ea52c537d" />


## 🌟 Key Features

1. **User Authentication & Authorization**:
   - Secure sign up and login with `bcryptjs` password hashing & JWT tokens.
   - Distinct roles: Guest & Host capabilities.
   - Protected routes in React for booking, host dashboards, and property creation.
   - 1-click Demo Logins for both Superhost and Guest accounts.

2. **Property Listings**:
   - Complete CRUD: Create, browse, update, and delete listings.
   - Multi-photo upload support via **Multer** and direct web image URLs.
   - Rich details: nightly price, maximum guests, bedrooms, beds, bathrooms, category, and amenities checklist.

3. **Search & Interactive Filters**:
   - Real-time search by city, country, or keyword.
   - Horizontal category filter bar with Airbnb-style icons (Beachfront, Cabins, Mansions, Amazing Pools, Countryside, Iconic Cities, Tiny Homes, Skiing, Castles, etc.).

4. **Booking System & Availability Engine**:
   - Dynamic stay calculation (nights × nightly rate + cleaning fee + service fee).
   - Real-time date availability validation preventing double bookings.
   - Booking cancellation with immediate status updates.

5. **User Dashboard**:
   - **Trips & Bookings**: Review all upcoming and past stays, view pricing breakdown, and cancel reservations.
   - **Host Dashboard / My Listings**: Track active listings and reservation counts, view public pages, or remove listings.

6. **Responsive Design**:
   - Built with Tailwind CSS, fully responsive across mobile phones, tablets, and desktop screens.

---

## 🛠️ Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS v4, Lucide React, React Router v6, Axios, Date-fns
- **Backend**: Node.js, Express.js, JWT, Multer, Morgan, CORS, Dotenv
- **Database**: MongoDB & Mongoose ODM

---

## 🚀 Quick Start Guide

### Prerequisites
- Node.js (v18 or higher) & npm
- MongoDB Community Server (installed locally or via MongoDB Atlas URI)

### 1. Backend Setup
```bash
cd server
npm install

# Start MongoDB service (if running locally on macOS via Homebrew)
brew services start mongodb/brew/mongodb-community

# Seed database with sample luxury properties and demo accounts
npm run seed

# Run backend development server (Runs on port 5001)
npm run dev
```

### 2. Frontend Setup
```bash
cd ../client
npm install

# Start Vite development server (Runs on port 5173)
npm run dev
```

Open your browser at [http://localhost:5173](http://localhost:5173).

---

## 🔑 Demo Accounts

Use these pre-seeded accounts or click the demo buttons inside the login modal:

| Role | Email | Password |
|---|---|---|
| **Superhost** | `elena@example.com` | `password123` |
| **Host** | `marcus@example.com` | `password123` |
| **Guest** | `sarah@example.com` | `password123` |

---

## 📡 API Endpoints

### Auth (`/api/auth`)
- `POST /api/auth/register` - Create new user account
- `POST /api/auth/login` - Authenticate & obtain JWT
- `GET /api/auth/me` - Get current user profile (Protected)

### Listings (`/api/listings`)
- `GET /api/listings` - Get all listings (supports `?category=`, `?search=`, `?guests=`)
- `GET /api/listings/:id` - Get single listing details
- `POST /api/listings` - Create new property listing with images (Protected)
- `PUT /api/listings/:id` - Update existing listing (Protected, Owner only)
- `DELETE /api/listings/:id` - Delete listing (Protected, Owner only)
- `GET /api/listings/user/my-listings` - Get current host's listings with booking counts (Protected)

### Bookings (`/api/bookings`)
- `POST /api/bookings` - Create reservation with overlap validation (Protected)
- `GET /api/bookings/my-bookings` - Get user's trips and reservations (Protected)
- `GET /api/bookings/host-reservations` - Get reservations made on user's listings (Protected)
- `PUT /api/bookings/:id/cancel` - Cancel a reservation (Protected)
- `GET /api/bookings/check-availability/:listingId` - Check date conflicts for calendar
