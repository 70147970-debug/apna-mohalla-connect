# Apna Mohalla Connect

A society management app for handling **complaints, maintenance requests, announcements, resident records and community services**.

| Layer | Tech |
|---|---|
| Frontend | React 18 (Vite), React Router, Axios |
| Backend | Node.js, Express 4 |
| Database | MySQL 8 (`mysql2`) |
| Auth | JWT (bcrypt-hashed passwords) |
| Notifications | Firebase Cloud Messaging + in-app notification list |
| UI/UX | Figma (design tokens live at the top of `client/src/index.css`) |

## Features

**Residents**: register (an admin approves the account), file and track complaints, request maintenance with a preferred date, read announcements, book community services, and get push and in-app notifications.

**Admin**: approve, edit or deactivate residents; update complaint status, priority and remarks; schedule and assign maintenance; post or pin announcements (which pushes a notification to every resident); manage the services directory and bookings; see dashboard counts.

## Project structure

```
MAD/
├── server/                 Express API
│   ├── db/schema.sql       MySQL tables
│   ├── db/setup.js         creates DB + tables, seeds admin & sample services
│   └── src/
│       ├── index.js        app entry
│       ├── config/db.js    MySQL pool
│       ├── middleware/auth.js   JWT verify / admin guard
│       ├── utils/notify.js      in-app + FCM notifications
│       └── routes/         auth, residents, complaints, maintenance,
│                           announcements, services, notifications, dashboard
└── client/                 React app
    ├── public/firebase-messaging-sw.js   background push handler
    └── src/
        ├── api.js, firebase.js
        ├── context/AuthContext.jsx
        ├── components/     Layout, shared UI helpers
        └── pages/          Login, Register, Dashboard, Complaints, Maintenance,
                            Announcements, Residents, Services, Notifications, Profile
```

## Setup

### 1. Install MySQL
```bash
sudo apt install mysql-server
```
(Or use XAMPP. Any MySQL 8 / MariaDB 10.5+ works.) Make sure you know a MySQL user and password that can create databases.

### 2. Backend
```bash
cd server
cp .env.example .env      # skip if .env already exists
```
Edit `server/.env`: set `DB_USER` / `DB_PASSWORD`, a long random `JWT_SECRET`, and the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you want for the first admin. Then:
```bash
npm install
npm run db:setup          # creates database, tables, admin user, sample services
npm run seed:demo          # optional: adds demo residents, complaints, announcements (remove: npm run seed:demo -- --remove)
npm run dev               # API on http://localhost:5000
npm test                  # in a second terminal while the API runs: end-to-end API checks
```

### 3. Frontend
```bash
cd client
npm install
npm run dev               # app on http://localhost:5173
```
Sign in with the admin account from `.env`, or register as a resident and approve them from **Residents**.

### 4. Push notifications (optional)
Without these settings the app still works; notifications just appear in the in-app 🔔 list.

1. Create a project at https://console.firebase.google.com and add a **Web app**.
2. **Client:** `cp client/.env.example client/.env` and fill in the `VITE_FIREBASE_*` values from Project settings → General. For `VITE_FIREBASE_VAPID_KEY`, generate a key pair under Project settings → Cloud Messaging → Web Push certificates.
3. **Server:** under Project settings → Service accounts, click **Generate new private key**. Save the JSON as `server/firebase-service-account.json` (it is git-ignored) and set `FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json` in `server/.env`.
4. Restart both servers. On the Notifications page, click **Enable**.

## API reference

All routes are under `/api`. Every route except register and login needs the header `Authorization: Bearer <token>`.

| Method | Route | Who | Purpose |
|---|---|---|---|
| POST | `/auth/register` | public | Resident sign-up (status = pending) |
| POST | `/auth/login` | public | Returns `{ token, user }` |
| GET/PUT | `/auth/me` | any | View / edit own profile, change password |
| PUT | `/auth/fcm-token` | any | Save this device's FCM token |
| GET | `/residents?status=&q=` | admin | List / search residents |
| PUT | `/residents/:id` | admin | Edit resident record |
| PATCH | `/residents/:id/status` | admin | `pending` / `active` / `inactive` |
| DELETE | `/residents/:id` | admin | Remove resident |
| GET/POST | `/complaints` | any | Residents see their own; admins see all |
| PATCH | `/complaints/:id` | admin | status, priority, admin_remarks |
| DELETE | `/complaints/:id` | owner (if open) / admin | Withdraw |
| GET/POST | `/maintenance` | any | Same pattern as complaints |
| PATCH | `/maintenance/:id` | admin | status, scheduled_date, assigned_to, admin_remarks |
| DELETE | `/maintenance/:id` | owner (if pending) / admin | Cancel |
| GET | `/announcements` | any | Pinned first; residents only see unexpired |
| POST/PUT/DELETE | `/announcements[/:id]` | admin | Posting one notifies all residents |
| GET | `/services` | any | Service directory |
| POST/PUT/DELETE | `/services[/:id]` | admin | Manage directory |
| POST | `/services/:id/book` | any | Book a service |
| GET | `/services/bookings` | any | Own bookings / all (admin) |
| PATCH | `/services/bookings/:id` | admin, or owner to cancel | Change booking status |
| GET | `/notifications` | any | Last 50 notifications |
| PATCH | `/notifications/:id/read`, `/notifications/read-all` | any | Mark read |
| GET | `/dashboard/stats` | any | Counts for dashboard cards |

## Database tables

`users` (residents + admins), `complaints`, `maintenance_requests`, `announcements`, `services`, `service_bookings`, `notifications`. See [server/db/schema.sql](server/db/schema.sql).

## UI design (Figma)

The screen designs live in Figma: https://www.figma.com/design/KUYcRjt8uLImP3Yu3nGzq6
They were captured from the running app with demo data loaded, as editable frames: desktop screens (1440 px) grouped into Authentication, Core screens and Services & management, plus a Mobile section with 9 phone screens (375 px) from the resident's view.
