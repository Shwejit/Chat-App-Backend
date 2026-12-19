# Samewave

Samewave is a browser client for the Chat App Backend. It uses the existing Express and Socket.IO server, with a room-first layout, a keyboard quick switcher, and self-hosted DM Sans and Instrument Serif. All conversation and account data comes from the backend.

## Run locally

Use Node.js 20.19+ or a supported newer LTS release. These commands work on macOS and Windows.

From the project root, start Docker Desktop and run:

```sh
docker compose up -d
npm ci
node scripts/migrate-direct-chats.js
npm start
```

The backend expects an existing PostgreSQL database and a root `.env` based on `.env.example`. Compose runs Redis, ZooKeeper, and Kafka. See the [backend setup](../README.md) for database and environment details. The optional `npm run worker` in a separate root terminal runs the Kafka notification consumer.

Open another terminal from the project root:

```sh
cd frontend
npm ci
npm run dev
```

Open <http://localhost:5173>. The frontend proxies `/api` and `/socket.io` to port 3000. If the backend uses a different origin, put this in `frontend/.env.local` and restart Vite:

```dotenv
BACKEND_ORIGIN=http://127.0.0.1:3000
```

To try live messaging, sign in as two different users in separate browser profiles or a regular and a private window. Create a room, open **Room details**, and copy its invite link or share it on WhatsApp. Open the link in the other browser and join. For a private chat, go to **People**, open a person's profile, and choose **Message**. Press Enter to send and Shift+Enter for a new line. Use Cmd+K on Mac or Ctrl+K on Windows to switch conversations.

Invites use the address used to open Samewave. A localhost link works only on the device serving the app. To invite someone on another device, open Samewave from a reachable URL or set the optional `VITE_PUBLIC_ORIGIN` in `frontend/.env.local` to your hosted frontend origin before running or building it.

## Build and serve

```sh
npm run check
npm run build
npm run preview
```

Serve `dist/` behind your HTTPS reverse proxy for deployment. Forward the interface on the same origin as both proxies:

| Browser path | Backend path | Proxy behavior |
| --- | --- | --- |
| `/api/*` | `/*` | Strip `/api`. Forward cookies and authorization headers. |
| `/socket.io/*` | `/socket.io/*` | Preserve the path and query string. Forward authorization, allow long polling, and disable buffering and caching. |
| Other paths | Static assets or `/index.html` | Serve the built frontend. |

The app holds its access token in memory and lets the backend manage the HTTP-only refresh cookie. The socket authenticates with the backend's raw Authorization header using HTTP long polling. See [Socket.IO client options](https://socket.io/docs/v4/client-options#extraheaders).

## Verify

The browser tests use Chromium and the real backend. The auth layout smoke test uses a live backend but creates no accounts. The two-user test creates users, a room, and messages. Enable it only against a disposable database.

```sh
npx playwright install chromium
npm run build
npm run test:e2e
```

For the full test set, set `E2E_WRITE=1` and `E2E_BACKEND_ORIGIN` to your disposable backend origin before running `npm run test:e2e`. On macOS or Linux use `export E2E_WRITE=1`. In PowerShell use `$env:E2E_WRITE = "1"`. You can optionally set `E2E_CHROME_PATH` to a system Chrome binary. The tests save desktop and mobile screenshots under `test-results/`.

## Integration behavior and backend work

- The frontend keeps the displayed room subscribed in real time and checks the other joined rooms for new messages in short batches. A single room subscription gives typing events the right context because their payload carries a user ID without a room ID. History also catches up after disconnects. Room list membership is refreshed after create, join, or leave.
- Newly received messages can appear in the session’s Activity view and trigger opt-in desktop alerts while the browser is open. The Kafka worker writes PostgreSQL notification records. A notifications API, unread counts across sessions, and push delivery would require backend support.
- History includes message text, times, and authors. Live receipts reflect confirmed delivery and seen events for each recipient during the session. Historical receipt hydration and precise per-message read boundaries require backend support. The current seen event marks eligible receipts for the whole room.
- Presence is tracked in memory and needs shared state across server replicas. The server checks room membership for subscriptions, history, and messaging. The legacy user creation route still bypasses password hashing, so public deployments need authentication hardening.
- The server does not correlate send errors or acknowledgments with a client message ID. The composer keeps the draft when confirmation times out and asks the sender to check history before resending.
- **Room details → View members** shows the current group roster. Only members of the group can load it.
- Attachments, message editing, room-wide search, and push alerts need additional backend APIs.

Design references include [Linear’s navigation and hierarchy](https://linear.app/now/how-we-redesigned-the-linear-ui), [Daylight’s editorial typography and motion](https://basement.studio/showcase/daylight-simplicity-in-motion), and the [Awwwards guide to notification permissions](https://pwa-book.awwwards.com/chapter-7).
