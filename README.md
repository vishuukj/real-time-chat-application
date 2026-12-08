# Real-Time Chat Application

A production-minded full-stack real-time messaging platform built with **Next.js (App Router)**, **React**, **Tailwind CSS**, **Node.js**, **Express.js**, **Socket.IO**, and **MongoDB (Mongoose)**.

## Features

- **Authentication & Sessions:** Registration, login, logout, and `/auth/me` session validation using **JWT in HttpOnly cookies** (`SameSite`, `Secure` in production) and **bcryptjs** password hashing.
- **User Profiles & Search:** Editable name, username, and profile avatar; debounced user search by name or `@username`.
- **1:1 & Group Conversations:** Idempotent private direct chats plus group chats with group name, member management, and admin-only controls.
- **Real-Time Messaging:** Instant message delivery over Socket.IO with server-side membership and sender validation.
- **Persistence & Pagination:** All messages stored in MongoDB with cursor-based pagination (`before` timestamp + `limit`).
- **Presence, Typing & Receipts:** Real-time online/offline status, `lastSeen` timestamps, typing indicators, sent/delivered/read receipts (`✓`, `✓✓`, blue `✓✓`), and unread message badges.
- **Image Sharing:** Secure image upload with magic-byte file type sniffing (JPEG, PNG, GIF, WebP), file size limits, and pluggable storage adapter (local disk for dev, Cloudinary for production).
- **Message Deletion:** Delete for self (`scope=me`) or delete for everyone (`scope=everyone`, sender-only).
- **Security:** Helmet headers, CORS origin allowlist, rate limiting, Zod request validation, Mongoose `sanitizeFilter`, and centralized error handling.

## Project Structure

```text
real-time-chat/
├── frontend/
│   ├── src/
│   │   ├── app/              # Next.js App Router pages (/, /login, /register)
│   │   ├── components/       # UI components (ChatShell, Sidebar, ChatWindow, Modals)
│   │   ├── context/          # AuthContext, SocketContext, ToastContext
│   │   ├── hooks/            # useConversations, useMessages, useDebounce
│   │   ├── lib/              # Socket.IO client & formatting helpers
│   │   └── services/         # Fetch API client layer
│   ├── .env.example
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── config/           # Environment & MongoDB connection
│   │   ├── controllers/      # REST route handlers
│   │   ├── middleware/       # Auth guard, Zod schemas, error handler
│   │   ├── models/           # User, Conversation, Message Mongoose schemas + indexes
│   │   ├── routes/           # Express routers
│   │   ├── services/         # chatService, tokenService, storageService, realtime
│   │   ├── sockets/          # Socket.IO auth & event handlers
│   │   ├── app.js            # Express app factory
│   │   └── server.js         # HTTP + Socket.IO entrypoint
│   ├── tests/                # Jest + Supertest + Socket.IO integration tests
│   ├── .env.example
│   └── package.json
└── README.md
```

## Prerequisites

- **Node.js** 20+ (tested on Node 24)
- **npm** 10+
- **MongoDB** 7+ or 8+ running locally (or MongoDB Atlas URI)

## Environment Setup

### 1. Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and fill in your values:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/real-time-chat
JWT_SECRET=replace-with-a-long-random-string-at-least-32-chars
COOKIE_SECRET=replace-with-another-long-random-string
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://localhost:3000
ALLOWED_ORIGINS=
PUBLIC_URL=http://localhost:5000
MAX_UPLOAD_MB=5
STORAGE_PROVIDER=local
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

Generate a strong `JWT_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 2. Frontend (`frontend/.env.local`)

Copy `frontend/.env.example` to `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
```

## Running Locally

### Start MongoDB
Ensure MongoDB is running on `127.0.0.1:27017` (on Windows: `net start MongoDB`, or start `mongod`).

### Start Backend
```bash
cd backend
npm install
npm run dev
```
The API + Socket.IO server runs on `http://localhost:5000`.

### Start Frontend
```bash
cd frontend
npm install
npm run dev
```
The Next.js app runs on `http://localhost:3000`.

## Scripts

### Backend (`backend/`)
- `npm run dev` — Start with `nodemon`
- `npm start` — Start in production mode
- `npm run lint` — Run ESLint across `src` and `tests`
- `npm test` — Run Jest integration tests (requires local MongoDB)

### Frontend (`frontend/`)
- `npm run dev` — Start Next.js dev server
- `npm run build` — Build production bundle
- `npm start` — Start production Next.js server
- `npm run lint` — Run ESLint

## API Routes

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Register user & set HttpOnly cookie |
| POST | `/auth/login` | Public | Login & set HttpOnly cookie |
| POST | `/auth/logout` | Public | Clear auth cookie |
| GET | `/auth/me` | Required | Get current authenticated user |
| GET | `/users/search?q=` | Required | Search users by name or username |
| GET | `/users/profile` | Required | Get own profile |
| PATCH | `/users/profile` | Required | Update name, username, or avatar |
| GET | `/conversations` | Required | List user conversations with unread counts |
| POST | `/conversations` | Required | Create or fetch 1:1 conversation |
| GET | `/conversations/:id` | Required | Get conversation details |
| GET | `/conversations/:id/messages` | Required | Paginated message history (`limit`, `before`) |
| POST | `/conversations/:id/messages` | Required | Send message (REST fallback) |
| POST | `/conversations/:id/read` | Required | Mark all unread messages in conversation read |
| DELETE | `/messages/:id?scope=me\|everyone` | Required | Delete message for self or everyone |
| POST | `/messages/:id/read` | Required | Mark single message read |
| POST | `/groups` | Required | Create group conversation |
| PATCH | `/groups/:id` | Required | Rename group (admin only) |
| POST | `/groups/:id/members` | Required | Add members to group (admin only) |
| DELETE | `/groups/:id/members/:userId` | Required | Remove member (admin) or leave group (self) |
| POST | `/uploads` | Required | Upload image attachment (`multipart/form-data`, field `file`) |

## Socket.IO Events

- **Client → Server:** `join_conversation`, `send_message`, `typing_start`, `typing_stop`, `message_delivered`, `message_read`, `presence_query`
- **Server → Client:** `presence_list`, `user_online`, `user_offline`, `receive_message`, `typing`, `message_delivered`, `message_read`, `message_deleted`, `conversation_updated`

## Deployment Notes

1. Set `NODE_ENV=production`, a 32+ character `JWT_SECRET`, and `FRONTEND_URL` to your deployed frontend origin.
2. If frontend and backend are hosted on different domains (e.g., Vercel + Render/Railway), keep `COOKIE_SAMESITE=none` (the default in production) and ensure both run over **HTTPS**.
3. Set `STORAGE_PROVIDER=cloudinary` with `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` so uploaded images persist across ephemeral container restarts.
4. Use a managed MongoDB cluster (e.g., MongoDB Atlas) for `MONGODB_URI`.
