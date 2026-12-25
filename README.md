# Krikbuzz Live

### Real-Time Cricket Match Centre with AI

Krikbuzz Live is a full-stack cricket match centre that delivers live scores, ball-by-ball commentary, AI-powered cricket insights, predictions, leaderboards and interactive fan chat.

The platform combines a real-time backend with a responsive web interface, using WebSockets for live match updates and persistent storage for match events.

## Features

### Live Cricket
- Live match scores and innings information.
- Ball-by-ball event tracking.
- Real-time updates using WebSockets.
- Reconnection and missed-event replay.
- Match centre and match history.

### AI-Powered Features
- AI-generated cricket commentary.
- Ask-the-Match question interface.
- Match predictions.
- Fallback handling when AI services are unavailable.

### Fan Features
- User registration and login.
- JWT-based authentication.
- Match predictions and leaderboard.
- Live match chat.
- Chat moderation and rate limiting.

### Administration
- Role-based access control.
- Admin dashboard.
- Fan account management.
- Admin-only match simulation.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL, Prisma ORM |
| Real-time | WebSocket |
| Caching | Redis |
| Authentication | JWT, bcrypt |
| Validation | Zod |
| AI | Google Gemini API |
| Infrastructure | Docker Compose |

## Project Structure

```text
krikbuzz-live/
├── backend/
│   ├── prisma/
│   ├── src/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   └── server.ts
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   └── package.json
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

## Prerequisites

- Node.js and npm
- Docker Desktop
- Git

## Local Development Setup

### 1. Clone the repository

```bash
git clone <YOUR_PUBLIC_REPOSITORY_URL>
cd krikbuzz-live
```

### 2. Configure Docker

Copy the environment template:

```powershell
Copy-Item .env.example .env
```

Set a secure local `POSTGRES_PASSWORD` in the root `.env` file.

### 3. Start PostgreSQL and Redis

```bash
docker compose up -d
```

### 4. Configure the backend

```powershell
cd backend
Copy-Item .env.example .env
```

Configure these variables in `backend/.env`:

| Variable | Description |
|---|---|
| PORT | Backend server port |
| DATABASE_URL | PostgreSQL connection string |
| REDIS_URL | Redis connection string |
| JWT_SECRET | JWT signing secret |
| JWT_EXPIRES_IN | Token expiration |
| NODE_ENV | Application environment |
| GEMINI_API_KEY | Google Gemini API key |
| GEMINI_MODEL | Gemini model identifier |

Install dependencies and initialize Prisma:

```bash
npm install
npx prisma generate
npx prisma migrate dev
```

Start the backend:

```bash
npm run dev
```

Backend: `http://localhost:4000`

Health check: `http://localhost:4000/api/health`

### 5. Configure the frontend

Open another terminal:

```powershell
cd frontend
```

Create `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_WS_URL=ws://localhost:4000
```

Install dependencies and start Next.js:

```bash
npm install
npm run dev
```

Frontend: `http://localhost:3000`

## API Overview

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/health` | GET | Health check |
| `/api/auth/signup` | POST | Register |
| `/api/auth/login` | POST | Login |
| `/api/auth/me` | GET | Current profile |
| `/api/matches` | GET | List matches |
| `/api/matches/:id/balls` | GET | Ball-by-ball events |
| `/api/matches/:id/ask` | POST | Ask match questions |
| `/api/matches/:id/predictions` | POST | Submit predictions |
| `/api/matches/:id/leaderboard` | GET | Leaderboard |
| `/api/matches/:id/chat` | GET | Chat history |
| `/api/matches/:id/chat` | POST | Send chat message |
| `/api/matches/:id/simulate` | POST | Admin match simulation |
| `/api/admin/fans` | GET | List fan accounts |
| `/api/admin/fans` | POST | Create fan account |

Protected endpoints require a JWT:

```http
Authorization: Bearer <JWT_TOKEN>
```

## WebSocket

Connect to:

```text
ws://localhost:4000/ws?matchId=<MATCH_ID>&since=<LAST_SEQUENCE>
```

The WebSocket service supports live match events and replay of missed ball events after reconnection.

## Development and Testing

Backend TypeScript check:

```bash
cd backend
npx tsc --noEmit
```

Frontend TypeScript check:

```bash
cd frontend
npx tsc --noEmit
```

Production builds:

```bash
npm run build
```

Run the build command separately inside the backend and frontend directories.

## Security

- Never commit `.env` or `.env.local` files.
- Never publish API keys, JWT secrets or database credentials.
- Keep example environment files restricted to placeholders.
- Use strong production secrets.
- Admin APIs require authentication and administrator authorization.

## Project Status

Core authentication, match APIs, WebSocket delivery, chat moderation, predictions, leaderboard and role-based access control have undergone local verification.

Production deployment and production infrastructure configuration remain separate steps.

## Admin Login

Krikbuzz Live provides a dedicated admin dashboard for authorized administrators.

- **Admin URL:** `http://localhost:3000/admin`
- **Admin Email:** `rajdip@example.com`
- **Admin Password:** `Rajdip@2026`

### Admin Capabilities
- View registered fan accounts.
- Create new fan accounts.
- Delete fan accounts.
- Access administrator-only match simulation.
