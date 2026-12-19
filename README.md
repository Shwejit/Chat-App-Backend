# Chat App Backend

A real-time chat application backend built with Node.js, Express, and Socket.IO — featuring JWT authentication, room-based messaging, presence tracking, and an async notification pipeline powered by Kafka.

## Description

This is a REST + WebSocket backend for a chat application. It handles user authentication, room/membership management, real-time message delivery with delivery/seen receipts, online presence, and fire-and-forget notifications processed asynchronously through Kafka. PostgreSQL is the primary data store (raw SQL, no ORM), Redis supports caching/session-related needs, and Kafka decouples notification creation from the message send path.

## Features

- JWT-based authentication (access + refresh token pair)
- Group rooms and private one-to-one chats with membership checks for history and live subscriptions
- Real-time messaging via Socket.IO (send, typing indicators, delivered/seen receipts)
- Online presence tracking (`user-online` / `user-offline` broadcasts, last-seen persistence)
- Asynchronous notification pipeline via Kafka (producer/consumer, decoupled from the send path)
- Centralized error handling with operational `AppError`s
- Request validation using Zod schemas
- Interactive API documentation via Swagger UI
- Dockerized Redis, Zookeeper, and Kafka for local development

## Architecture

The project follows a layered, per-resource architecture. Each resource (auth, user, room, message) flows through the same set of layers:

```
route -> verifyToken (if protected) -> validate(schema) -> controller -> service -> repository -> pg pool
```

| Layer | Responsibility |
|---|---|
| `routes/` | Express routers, wires middleware + controller |
| `controllers/` | Parses requests, calls services, shapes responses |
| `services/` | Business logic, throws `AppError` on failure |
| `repositories/` | Raw SQL via `pg` pool, no business logic |
| `validations/` | Zod schemas used by the `validate` middleware |

Real-time events are handled separately through Socket.IO: presence and room-join handlers live in `server.js`'s top-level connection handler, while chat message events (send, typing, delivered, seen) are registered per-connection via `registerChatEvents`.

Sending a message also publishes an event to Kafka, which is consumed independently by a notification worker process to create notification records — keeping the synchronous request/response path fast and decoupled from notification creation.

## Tech Stack

- **Runtime:** Node.js (ESM modules)
- **Framework:** Express 5
- **Real-time:** Socket.IO
- **Database:** PostgreSQL (`pg`, raw SQL)
- **Cache:** Redis
- **Messaging:** Kafka (`kafkajs`)
- **Auth:** JSON Web Tokens (`jsonwebtoken`), `bcrypt` for password hashing
- **Validation:** Zod
- **API Docs:** `swagger-jsdoc` + `swagger-ui-express`
- **Dev tooling:** Nodemon, ESLint
- **Containerization:** Docker Compose (Redis, Zookeeper, Kafka)

## Folder Structure

```
chat_app_backend/
├── server.js                     # Entry point — connects Redis/Kafka, starts HTTP + Socket.IO server
├── worker.js                     # Standalone notification worker (Kafka consumer)
├── docker-compose.yml            # Redis, Zookeeper, Kafka containers
├── src/
│   ├── app.js                    # Express app setup, mounts all routers
│   ├── config/                   # DB pool, Redis client, Kafka client, Swagger config
│   ├── controllers/              # Request/response handling per resource
│   ├── services/                 # Business logic per resource
│   ├── repositories/              # Raw SQL data access per resource
│   ├── routes/                   # Express routers per resource
│   ├── validations/               # Zod schemas per resource
│   ├── middlewares/               # Auth, validation, error handling
│   ├── producers/                # Kafka message producer
│   ├── consumers/                # Kafka message consumer (notifications)
│   ├── socket/                   # Socket.IO server, auth middleware, chat event handlers
│   └── utils/                    # AppError, asyncHandler, JWT, password hashing helpers
```

## Installation

```bash
# Clone the repository
git clone <repository-url>
cd chat_app_backend

# Install dependencies
npm install

# Start Redis, Zookeeper, and Kafka containers
docker-compose up -d
```

## Environment Variables

Create a `.env` file in the project root with the following variables:

| Variable | Description |
|---|---|
| `PORT` | Port the HTTP server listens on |
| `DB_USER` | PostgreSQL user |
| `DB_HOST` | PostgreSQL host |
| `DB_NAME` | PostgreSQL database name |
| `DB_PASSWORD` | PostgreSQL password |
| `DB_PORT` | PostgreSQL port |
| `JWT_ACCESS_SECRET` | Secret used to sign/verify access tokens |
| `JWT_REFRESH_SECRET` | Secret used to sign/verify refresh tokens |
| `REDIS_URL` | Redis connection URL |

> Note: the Kafka broker address is currently hardcoded to `localhost:9092` in `src/config/kafka.js` rather than read from the environment.

## Running the Project

```bash
# Sanity-check the database connection
node src/config/test-db.js

# Add the direct chat table after the existing tables are ready
node scripts/migrate-direct-chats.js

# Run the API server in development mode (auto-restart)
npm run dev

# Run the API server (production-style, single run)
npm start

# Run the notification worker (Kafka consumer)
npm run worker
```

> The server connects to Redis and Kafka before it starts listening for HTTP requests — make sure `docker-compose up -d` has been run and containers are healthy first.

## API Documentation

Once the server is running, interactive Swagger documentation is available at:

```
http://localhost:<PORT>/api-docs
```

### Socket.IO Events

The server reads the raw access token from the socket's `Authorization` header. Browser clients use polling to send that header.

`POST /rooms/direct/:userId` opens or returns the private conversation with that user. The response has a `roomId`. The two participants find it in `GET /rooms` with `direct_peer_id` and `direct_peer_name` and use the existing messages API for history. Group join and leave routes reject direct chats.

`GET /rooms/:roomId/members` returns the IDs and display names of group members. The requester must belong to that group.

| Event | Direction | Description |
|---|---|---|
| `join-room` | client → server | Subscribes a room member by room ID and acknowledges access |
| `direct-chat-created` | server → participants | Signals that a new direct conversation is available |
| `user-online` / `user-offline` | server → all clients | Presence broadcast |
| `send-message` | client → server | Sends a message, broadcasts `new-message` to the room |
| `typing` / `stop-typing` | client ↔ room | Ephemeral typing indicator |
| `message-seen` | client → server | Marks messages seen, broadcasts updated receipts |
| `message-delivered` | client → server | Marks message delivered, notifies sender directly |

## Future Improvements

- Move Kafka broker configuration to environment variables
- Add a test suite and CI-integrated linting
- Move `onlineUsers` presence tracking from in-memory to Redis for multi-instance scaling
- Add rate limiting and request logging middleware

## Author

**Shwejit Shri**
GitHub: [@Shwejit](https://github.com/Shwejit)
