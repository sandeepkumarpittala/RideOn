# Ride On

### Same direction. Shared journey.

Ride On is a full-stack bike-pooling platform that connects riders
and passengers travelling in the same direction, helping them share
travel costs and make everyday commuting more convenient.

## Live Demo

- **Application:** https://rideon-frontend-xzrs.onrender.com
- **Backend API:** https://rideon-backend-jowx.onrender.com
- **API Health:** https://rideon-backend-jowx.onrender.com/api/health

The hosted application is an independent portfolio demonstration
environment. Register a new account to explore its features.

## Problem Statement

Daily commuters often travel along similar routes independently.
This can increase individual travel expenses and leave available
passenger capacity unused.

Ride On provides a platform where bike owners can publish upcoming
journeys and passengers can discover and book suitable rides based
on their travel requirements.

## Key Features

### Authentication and User Management

- User registration and login
- JWT-based authentication
- Password hashing using bcrypt
- Protected routes
- Role-based authorization
- User profile and password management
- Account activation and suspension controls

### Vehicle Management

- Register and manage owned vehicles
- Vehicle ownership validation
- Duplicate registration prevention
- Active journey and vehicle consistency checks

### Ride Management

- Publish, edit and cancel rides
- Configure departure time and travel contribution
- Manage available passenger capacity
- Driver ride history
- Automatic ride expiration
- Interactive map-based location selection

### Normal and Smart Ride Search

- Address-based ride search
- Geographic ride discovery
- Configurable matching radius
- Route proximity analysis
- Travel direction validation
- Geographic match scoring and ranking
- Optional external address lookup and road-routing integration
- Manual location selection and straight-line fallback

### Booking and Journey Management

- Book available passenger seats
- Driver and passenger booking dashboards
- Booking cancellation
- Journey start and completion
- Transaction-based booking consistency
- Prevention of conflicting active operations

### Real-Time Communication

- Booking-specific driver and passenger conversations
- Socket.IO communication
- Persistent MongoDB message history
- Unread message indicators
- Message validation and rate limiting
- Participant-based conversation authorization
- Read-only history for completed or cancelled journeys

### Ratings, Reviews and Safety

- Post-journey ratings and reviews
- User reputation information
- Safety reporting
- Report status tracking
- Review visibility moderation

### Administration

- Administrative dashboard and platform statistics
- User, ride and booking management
- Account suspension and reactivation
- Safety report moderation
- Review visibility management
- Administrative audit logs


## Application Screenshots

### Homepage

![Ride On Homepage](docs/screenshots/home.png)

### User Dashboard

![User Dashboard](docs/screenshots/dashboard.png)

### Offer a Ride

![Offer a Ride](docs/screenshots/offer-ride.png)

### Smart Route Search

![Smart Route Search](docs/screenshots/smart-search.png)

### Driver Booking Management

![Driver Bookings](docs/screenshots/driver-bookings.png)

### Real-Time Booking Chat

![Real-Time Chat](docs/screenshots/chat.png)

### Administration Dashboard

![Admin Dashboard](docs/screenshots/admin-dashboard.png)


## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS 4 |
| Routing | React Router |
| Forms | React Hook Form, Zod |
| HTTP Client | Axios |
| Maps | Leaflet, React Leaflet |
| Backend | Node.js 24, Express 5, TypeScript |
| Database | MongoDB Atlas, Mongoose |
| Authentication | JWT, bcrypt |
| Real-time Communication | Socket.IO |
| Security Middleware | Helmet, CORS, express-rate-limit |
| Testing | Node.js Test Runner, Supertest, MongoDB Memory Server |
| Code Quality | ESLint, TypeScript |
| Deployment | Render Static Site, Render Web Service |

## System Architecture

```mermaid
flowchart TD
    A[Driver] --> C[React Frontend]
    B[Passenger] --> C
    D[Administrator] --> C

    C -->|HTTPS REST API| E[Express Backend]
    C <-->|Socket.IO| F[Real-Time Server]

    E --> G[Authentication and Authorization]
    E --> H[Controllers and Services]
    F --> H

    H --> I[Mongoose Models]
    I --> J[(MongoDB Atlas)]

    H -. Optional integrations .-> K[Geocoding Provider]
    H -. Optional integrations .-> L[Road Routing Provider]

    M[Ride Expiration Scheduler] --> I
```

The frontend and backend are independently deployed. REST APIs
handle application operations, while Socket.IO provides real-time
booking communication.

MongoDB stores application data, and database transactions are used
for operations requiring consistency across multiple records.

## Database Design

The project uses the following main data models:

| Model | Responsibility |
| --- | --- |
| User | Account information, authentication and authorization |
| Vehicle | Registered vehicle details and ownership |
| Ride | Published journey, geographic data and ride lifecycle |
| Booking | Passenger reservation and journey status |
| Message | Booking-specific conversation history |
| Review | Journey feedback and ratings |
| Report | User safety reports |
| AdminAudit | Administrative moderation history |

Reusable geographic schemas represent GeoJSON points and route
geometry.

### Conceptual Database Relationships

```mermaid
erDiagram
    USER ||--o{ VEHICLE : owns
    USER ||--o{ RIDE : offers
    VEHICLE ||--o{ RIDE : serves
    RIDE ||--o{ BOOKING : receives
    USER ||--o{ BOOKING : participates
    BOOKING ||--o{ MESSAGE : contains
    USER ||--o{ MESSAGE : sends
    BOOKING ||--o{ REVIEW : receives
    USER ||--o{ REVIEW : writes
    USER ||--o{ REPORT : submits
    USER ||--o{ ADMIN_AUDIT : performs
```

This diagram represents conceptual relationships rather than every
individual schema field or database index.

## Smart Route Matching

Ride On supports geographic matching in addition to conventional
address-based ride search.

The matching process:

1. Validates passenger pickup and destination coordinates.
2. Retrieves eligible available ride candidates.
3. Measures geographic distance using the Haversine formula.
4. Calculates proximity to the available route geometry or fallback
   straight-line route.
5. Verifies that pickup precedes destination along the ride direction.
6. Rejects unsuitable or reverse-direction candidates.
7. Calculates geographic match scores.
8. Ranks suitable rides before applying the requested result limit.

The matching radius is configurable. When external road routing is
unavailable, the application uses a straight-line approximation.

## Ride and Booking Workflow

```mermaid
flowchart LR
    A[Publish Ride] --> B[Search Ride]
    B --> C[Confirm Booking]
    C --> D[Start Journey]
    D --> E[Complete Journey]
    E --> F[Submit Reviews]
```

Ride and booking lifecycle rules are enforced by the backend.

## Project Structure

```text
RideOn/
|-- backend/
|   |-- scripts/
|   |-- src/
|   |   |-- config/
|   |   |-- controllers/
|   |   |-- jobs/
|   |   |-- middleware/
|   |   |-- models/
|   |   |-- routes/
|   |   |-- services/
|   |   |-- utils/
|   |   |-- validators/
|   |   |-- app.ts
|   |   |-- server.ts
|   |-- tests/
|   |-- .env.example
|   |-- package.json
|
|-- frontend/
|   |-- src/
|   |   |-- assets/
|   |   |-- components/
|   |   |-- config/
|   |   |-- context/
|   |   |-- hooks/
|   |   |-- pages/
|   |   |-- routes/
|   |   |-- services/
|   |   |-- types/
|   |   |-- utils/
|   |   |-- validators/
|   |-- package.json
|
|-- README.md
```

## Backend API Modules

The backend organizes its REST APIs into modules for:

- Authentication
- Users
- Vehicles
- Rides and smart search
- Bookings and journey lifecycle
- Locations and routing
- Chat history and unread messages
- Reviews and reputation
- Safety reports
- Administration and moderation

The route definitions are available in `backend/src/routes`.

### Selected Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Application health |
| POST | `/api/auth/login` | User login |
| GET | `/api/chat/:bookingId/messages` | Conversation history |
| GET | `/api/chat/:bookingId/unread` | Unread message count |
| PATCH | `/api/chat/:bookingId/read` | Mark received messages as read |
| POST | `/api/reviews` | Submit review |
| GET | `/api/reviews/booking/:bookingId/eligibility` | Review eligibility |
| GET | `/api/reviews/user/:userId/reputation` | User reputation |

Protected endpoints require authentication and applicable ownership
or role permissions.

## Security and Reliability

Implemented protections include:

- Password hashing using bcrypt
- JWT authentication and token expiration
- Role-based and resource ownership authorization
- Zod request validation
- HTTP security headers
- Restricted CORS configuration
- API and authentication rate limiting
- Booking-specific chat authorization
- Geographic coordinate validation
- Database indexes and uniqueness constraints
- MongoDB transactions for critical concurrent operations
- Account suspension and active journey consistency checks
- Administrative audit records
- Production environment validation
- Graceful server shutdown
- Isolated test database setup

These protections reduce common application risks but do not
constitute an independent security certification.

## Local Installation

### Prerequisites

- Node.js 24.x
- npm
- Git
- MongoDB Atlas or a MongoDB replica set supporting transactions

The application was developed and tested using Node.js 24.13.1.

### Clone the Repository

```bash
git clone https://github.com/sandeepkumarpittala/RideOn.git
cd RideOn
```

### Backend Setup

```bash
cd backend
npm ci
```

Create a local `.env` file using `backend/.env.example`.

Example configuration:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173

MONGODB_URI=YOUR_MONGODB_CONNECTION_STRING

JWT_SECRET=YOUR_SECURE_GENERATED_SECRET
JWT_EXPIRES_IN=7d

GEOCODING_ENABLED=false
GEOCODING_BASE_URL=
GEOCODING_USER_AGENT=

ROUTING_ENABLED=false
ROUTING_BASE_URL=
ROUTING_PROFILE=driving
```

Replace placeholder credentials with your own values.

Generate a secure JWT secret privately:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Start the backend:

```bash
npm run dev
```

Backend health endpoint:

```text
http://localhost:5000/api/health
```

### Frontend Setup

Open another terminal from the repository root:

```bash
cd frontend
npm ci
```

Create `frontend/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the development server:

```bash
npm run dev
```

Application:

```text
http://localhost:5173
```

Never commit real environment credentials. Frontend environment
variables must not contain private database credentials or JWT
signing secrets.

## Testing

### Backend Regression Testing

Recorded development regression results as of December 22, 2026:

| Metric | Result |
| --- | ---: |
| Total tests | 612 |
| Passed | 612 |
| Failed | 0 |
| Test suites | 38 |

The automated tests cover authentication, vehicles, rides, booking,
route matching, chat, reviews, reporting, administration and
concurrent operation consistency.

The integration test infrastructure uses an isolated temporary
MongoDB replica set.

### Run Backend Tests

```bash
cd backend
npm test
```

Selected test suites:

```bash
npm run test:matching
npm run test:smart-search
npm run test:chat
npm run test:review-report
npm run test:admin
npm run test:admin-concurrency
```

The temporary MongoDB test environment may require downloading a
MongoDB server binary on its first run.

### Frontend Validation

```bash
cd frontend
npm run lint
npm run build
```

### Hosted Deployment Checks

| Check | Result |
| --- | --- |
| Backend health endpoint | Passed |
| Frontend availability | Passed |
| Allowed-origin CORS | Passed |
| Login preflight | Passed |
| Socket.IO polling handshake | Passed |
| React Router rewrite | Passed |

Driver, passenger and administrator workflows were also manually
tested in the hosted demonstration environment.

## Deployment

| Component | Platform |
| --- | --- |
| Frontend | Render Static Site |
| Backend | Render Web Service |
| Database | MongoDB Atlas |

Frontend build configuration:

```text
Root Directory: frontend
Build Command: npm ci --include=dev && npm run build
Publish Directory: dist
```

Backend build configuration:

```text
Root Directory: backend
Build Command: npm ci --include=dev && npm run build
Start Command: npm start
Health Check Path: /api/health
```

The static site uses a rewrite from `/*` to `/index.html` to support
client-side routing.

Production credentials are stored in the hosting environment.
The hosted demonstration database is separate from local
development data.

## Current Limitations

- The hosted application is a portfolio demo on free hosting.
  Initial requests may be delayed by service cold starts.
- External geocoding and road-routing providers are disabled
  in the hosted demo.
- Geographic matching without road geometry uses an approximation,
  not a guaranteed road-route estimate.
- The platform supports one passenger per bike.
- The project does not currently provide integrated payments,
  identity verification or live GPS journey tracking.
- Further load testing, proxy-aware rate-limit verification,
  distributed infrastructure, operational monitoring and safety
  processes would be required before a real-world public launch.

## Future Enhancements

- Configured production geocoding and road-routing providers
- Live journey tracking with explicit user consent
- Notifications
- Identity and vehicle verification workflows
- Advanced operational monitoring
- Scalable real-time and rate-limiting infrastructure
- Automated frontend end-to-end testing

## Developer

**Pittala Sandeep Kumar**

Full-Stack Developer | MERN Stack | TypeScript

GitHub: https://github.com/sandeepkumarpittala

## Project Purpose

Ride On was developed as a full-stack engineering portfolio project
to demonstrate real-world application architecture, database
consistency, geographic algorithms, real-time communication,
security controls, automated testing and cloud deployment.
