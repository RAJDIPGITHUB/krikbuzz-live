# Krikbuzz Live — System Architecture

## 1. Overview

Krikbuzz Live follows a full-stack client-server architecture designed for real-time cricket match updates, persistent match data, AI-powered features and interactive fan experiences.

The system consists of:

- Next.js frontend
- Express and Node.js backend
- PostgreSQL database
- Prisma ORM
- Redis
- WebSocket communication
- Google Gemini API integration

## 2. High-Level Architecture

```mermaid
flowchart TD
    A[Fan / Admin Browser] --> B[Next.js Frontend]
    B -->|REST API| C[Express Backend]
    B <-->|WebSocket| D[WebSocket Server]
    C --> E[Authentication Middleware]
    E --> F[Controllers]
    F --> G[Services]
    G --> H[Prisma ORM]
    H --> I[(PostgreSQL)]
    G --> J[(Redis)]
    G --> K[Google Gemini API]
    D --> I
```

## 3. Frontend Architecture

The frontend is built using Next.js, React and TypeScript.

Responsibilities include:

- Rendering the homepage and match centre.
- Displaying live scores and ball-by-ball commentary.
- Managing login and registration.
- Providing prediction and leaderboard interfaces.
- Supporting real-time fan chat.
- Providing an administrator dashboard.
- Connecting to REST and WebSocket services.

Frontend URL during development:

`http://localhost:3000`

## 4. Backend Architecture

The backend uses Node.js, Express and TypeScript.

Its responsibilities include:

- Authentication and authorization.
- Match and innings management.
- Ball-by-ball event processing.
- Prediction processing.
- Leaderboard calculation.
- Chat management and moderation.
- AI question handling.
- Match simulation.
- WebSocket event distribution.

Backend URL during development:

`http://localhost:4000`

Health endpoint:

`GET /api/health`

### Backend Layers

| Layer | Responsibility |
|---|---|
| Routes | HTTP endpoint definitions |
| Controllers | Request handling and responses |
| Middleware | Authentication and authorization |
| Services | Business logic |
| Prisma | Database access |
| WebSocket Hub | Real-time event distribution |

## 5. Database Architecture

PostgreSQL provides persistent application storage.

Prisma ORM provides typed database access and schema management.

The database supports application entities including:

- Users
- Matches
- Ball events
- Predictions
- Chat messages

The actual database relationships and constraints are defined in the Prisma schema.

## 6. Real-Time Communication

WebSocket communication provides live match updates.

Connection format:

`ws://localhost:4000/ws?matchId=<MATCH_ID>&since=<LAST_SEQUENCE>`

### Event Delivery

1. A client connects to a match.
2. The server registers the client.
3. Previously missed ball events are retrieved using the sequence number.
4. Events are delivered in ascending sequence order.
5. Live events received during replay are buffered.
6. Pending events are delivered without duplicate sequence processing.
7. The connection continues receiving live updates.

This mechanism supports reconnecting clients and recovering missed ball events.

## 7. Authentication and Authorization

The application uses JSON Web Tokens (JWT) for authentication and bcrypt for password hashing.

Two application roles are supported:

- FAN
- ADMIN

### Authorization Flow

```mermaid
flowchart TD
    A[Login Request] --> B[Validate Credentials]
    B --> C{Credentials Valid?}
    C -->|No| D[Reject Request]
    C -->|Yes| E[Issue JWT]
    E --> F[Authenticated API Request]
    F --> G[Verify JWT]
    G --> H{Role Required?}
    H -->|FAN or ADMIN| I[Fan Features]
    H -->|ADMIN| J[Admin Features]
    H -->|Unauthorized| K[Reject Request]
```

Admin-only routes require both authentication and administrator authorization.

## 8. AI Integration

Google Gemini API integration supports AI-powered cricket functionality.

Features include:

- Cricket commentary generation.
- Match-related question answering.
- Chat moderation.

Fallback handling is implemented for AI service failures so that selected application features can continue operating when the external AI service is unavailable.

## 9. Redis

Redis supports caching and rate-limiting operations.

Chat rate limiting uses Redis-backed atomic operations to enforce message submission limits.

## 10. Match Simulation

The backend includes a cricket match simulator.

The simulator generates ball events and updates match state. Administrative simulation endpoints are protected by authentication and role-based authorization.

## 11. Security

Security controls include:

- JWT authentication.
- bcrypt password hashing.
- Role-based authorization.
- Request validation using Zod.
- Chat moderation.
- Redis-backed rate limiting.
- Environment-based configuration.
- Protected administrative operations.

API keys and secrets must remain outside the public repository.

## 12. Infrastructure

Docker Compose provides local PostgreSQL and Redis services.

Development services:

| Service | Default Port |
|---|---:|
| Frontend | 3000 |
| Backend | 4000 |
| PostgreSQL | 5432 |
| Redis | 6379 |

## 13. Verification

The following areas have undergone local testing:

- Backend and frontend TypeScript checks.
- Authentication and role-based access control.
- Public match APIs.
- Ball-event replay.
- WebSocket reconnection and fan-out.
- Chat delivery and moderation.
- Prediction and leaderboard APIs.
- Admin-only operations.

Production deployment and production-scale performance remain separate validation activities.