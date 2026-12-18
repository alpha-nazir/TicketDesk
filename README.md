# TicketDesk: Customer Support & Ticket Management System

A full-stack helpdesk where **customers** raise support tickets, **agents** resolve them, and **admins** assign work and track performance. It has live updates, SLA tracking and optional AI assistance.

**Live demo:** https://ticket-desk-eosin.vercel.app
**Demo accounts:** use the one-click buttons on the login page, or sign in with the password `Demo@123`.

| Role | Email |
|---|---|
| Customer | customer@demo.com |
| Agent | agent@demo.com |
| Admin | admin@demo.com |

> The app runs on free hosting, so the first load after a quiet period can take up to a minute while the server and database wake up.

## Screenshots

### Customer ticket thread
<img src="screenshots/Customer ticket thread.png" width="100%" alt="Customer ticket thread">

### Agent dashboard
<img src="screenshots/Agent dashboard.png" width="100%" alt="Agent dashboard">

### Admin assign and manage
<img src="screenshots/Admin assign and manage.png" width="100%" alt="Admin assign and manage">

### Admin analytics
<img src="screenshots/Admin analytics.png" width="100%" alt="Admin analytics">

### AI Job Assistant

## Features

**Customer**
- Register, log in, create tickets with a priority and category
- Search, filter and paginate their own tickets
- Reply in a conversation thread, follow the status and history, and close a ticket

**Agent**
- Dashboard of assigned tickets with status cards (open, in progress, waiting, overdue, resolved)
- Filter and sort by due date or priority
- Reply to customers, write **internal notes** that customers never see, and change status or priority
- **AI suggested replies** and an **AI triage** card (suggested category and priority)

**Admin**
- See every ticket, filter by agent or *Unassigned*, and assign tickets from a dropdown
- Create agents and admins, and deactivate users (the demo accounts are protected)
- **Analytics:** ticket volume per day, breakdown by status, priority and category, SLA compliance, average resolution time, and agent performance

**Platform**
- **Real-time:** a notification bell and live ticket threads over Socket.io
- **SLA tracking:** due dates by priority (urgent 4h, high 24h, medium 48h, low 72h) and an overdue flag
- **Audit trail:** every status, priority and assignment change is recorded in the ticket history

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, React Router, Tailwind CSS, Recharts, Axios |
| Backend | Node.js, Express, Socket.io, Zod |
| Database | PostgreSQL (Neon) |
| Auth | JWT (HS256), bcrypt |
| AI | OpenRouter API |
| Hosting | Vercel (frontend), Render (backend), Neon (database) |

## Architecture

```
Browser (React + Vite, Vercel)
   |  REST (JSON)           |  WebSocket (Socket.io)
   v                        v
Express API + Socket.io (Render)  ---->  OpenRouter (AI, optional)
   |
   v
PostgreSQL (Neon)
```

## Design decisions

- **Access control lives on the server.** List queries are scoped by role in SQL: customers see their own tickets, agents see tickets assigned to them, admins see everything. The UI only hides links.
- **Deactivation takes effect immediately.** The auth middleware re-checks the user in the database on every request, so a disabled account is blocked even if its token is still valid.
- **Internal notes cannot leak.** The REST endpoint filters them out for customers, and live events for notes go only to a staff-only Socket.io room that customers can never join.
- **Safe concurrent updates.** Status, priority and assignment changes run in transactions with row locks (`SELECT ... FOR UPDATE`) and write to the audit table in the same transaction.
- **Fast search.** A generated `tsvector` column with a GIN index powers full-text search instead of `LIKE`.
- **AI is optional and never blocks work.** Triage runs in the background after the ticket is saved, and falls back to another model if one fails. Suggested replies are drafts that an agent reviews before sending. Ticket text is treated as untrusted input in the prompts.

## Security

- Passwords hashed with bcrypt, JWT pinned to HS256 (other algorithms and `alg=none` are rejected)
- Rate limits: 10 failed logins per 15 minutes, 10 registrations per hour, 500 API requests per 15 minutes (per IP)
- Helmet security headers, a CORS allow-list, and a 100 KB request body limit
- Zod validation on request bodies, parameterized SQL everywhere, and a fixed allow-list for sort options
- The server refuses to start in production without a strong `JWT_SECRET` and a `CLIENT_URL`
- Errors return clean JSON with no stack traces

## Run it locally

**Requirements:** Node.js 18+ and a PostgreSQL database (a free [Neon](https://neon.tech) project works).

```bash
git clone https://github.com/YOUR-USERNAME/ticketdesk.git
cd ticketdesk

# 1. Database: run server/db/schema.sql in your Postgres (Neon SQL Editor)

# 2. Backend
cd server
cp .env.example .env        # then fill in DATABASE_URL and JWT_SECRET
npm install
node src/seed.js            # creates the 3 demo accounts
npm run dev                 # http://localhost:5000

# 3. Frontend (new terminal)
cd client
cp .env.example .env
npm install
npm run dev                 # http://localhost:5173
```

### Environment variables

**server/.env**

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string |
| `JWT_SECRET` | yes | Random string, 32+ characters in production |
| `CLIENT_URL` | production | Frontend URL(s) for CORS, comma-separated, no trailing path |
| `PORT` | no | Defaults to 5000 |
| `OPENROUTER_API_KEY` | no | Enables the AI features |
| `OPENROUTER_MODEL` | no | Defaults to `openrouter/free` |

**client/.env**

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend URL ending in `/api` |
| `VITE_SOCKET_URL` | Backend URL (no `/api`) |

## API overview

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Tickets | `POST /api/tickets`, `GET /api/tickets` (search, filters, sort, pagination), `GET /api/tickets/stats/summary`, `GET /api/tickets/:id`, `PATCH /api/tickets/:id`, `PATCH /api/tickets/:id/assign`, `POST /api/tickets/:id/close` |
| Messages | `GET` and `POST /api/tickets/:ticketId/messages` |
| Notifications | `GET /api/notifications`, `PATCH /api/notifications/read-all`, `PATCH /api/notifications/:id/read` |
| Users (admin) | `GET`, `POST /api/users`, `PATCH /api/users/:id` |
| Other | `GET /api/categories`, `POST /api/ai/suggest-reply`, `GET /api/analytics?days=30` |

**Socket events:** the server emits `notification`, `message:new` and `ticket:updated`. The client emits `ticket:join` and `ticket:leave`.

## Project structure

```
ticketdesk/
├── client/                 React + Vite app
│   └── src/
│       ├── api/            Axios instance
│       ├── components/     Layout, NotificationBell, Badges, PasswordInput
│       ├── context/        AuthContext, SocketContext
│       ├── pages/          customer/, staff/, admin/, Login, Register
│       └── routes/         ProtectedRoute (role based)
└── server/
    ├── db/schema.sql
    └── src/
        ├── config/         db, env validation
        ├── middleware/     auth, role, rate limits, error handler
        ├── routes/         auth, tickets, messages, notifications, users, ai, analytics
        ├── services/       notify (DB + Socket.io), ai (OpenRouter)
        ├── sockets.js      Socket.io auth and rooms
        └── index.js
```

## Roadmap

- File attachments on tickets
- Email notifications
- Change and reset password
- Automated test suite
- Split the Analytics page into its own code chunk to shrink the initial bundle