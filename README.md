# Apna Mohalla Connect

A society management app for handling **complaints, maintenance requests, announcements, resident records and community services**. It runs as a website and as an Android app.

**Repository:** https://github.com/70147970-debug/apna-mohalla-connect

## Team

Mobile Application Development project.

| Name | SAP ID |
|---|---|
| Qamar Nawaz | 70147970 |
| Haseeb ur Rehman | 70149339 |
| Abdul Moeed | 7014780 |

### Contributions

Each member writes their own line here from their GitHub account.

- **Qamar Nawaz:** project setup, Express API and MySQL database, React web app, role-based login, Android app (Capacitor).
- **Haseeb ur Rehman:** Android app setup and build guide (docs/ANDROID.md): running the app on the emulator, building the APK, using a real phone, and troubleshooting.
- **Abdul Moeed:** _(Abdul Moeed: describe your work here)_

| Layer | Tech |
|---|---|
| Frontend | React 18 (Vite), React Router, Axios |
| Backend | Node.js, Express 4 |
| Database | MySQL 8 (`mysql2`) |
| Auth | JWT (bcrypt-hashed passwords) |
| Notifications | Firebase Cloud Messaging + in-app notification list |
| UI/UX | Figma (design tokens live at the top of `client/src/index.css`) |

## Features

The app opens on a **role selection** screen: *Society Member*, *Society Owner* or *Society Administrator*. Each role has its own sign-in screen (email **or** phone number). The server checks the chosen role against the account's real role, so a member can't sign in through the owner or administrator screen. Several societies can use one installation; everyone only sees their own society's data.

**Society Member** (stored as role `resident`): register for a society (an administrator approves the account), file and track complaints, request maintenance with a preferred date, read announcements, book community services, and get push and in-app notifications.

**Society Administrator** (`admin`): approve, edit, deactivate or reset the password of members; update complaint status, priority and remarks; schedule and assign maintenance; post or pin announcements (which pushes a notification to every member of the society); manage the services directory and bookings; see dashboard counts. There is no public administrator sign-up: owners create administrator accounts.

**Society Owner** (`owner`): registers a new society with ownership details (registration no., CNIC). Once verified, sees a read-only overview of the whole society, edits the society profile, and creates, deactivates or resets the password of administrators. Owners can't do administrator work (approving members, handling complaints).

**System administrator**: the first admin (`ADMIN_EMAIL`, flagged `is_superadmin`) also verifies new society owners on the *Owner Verification* page.

**Forgot password**: the app doesn't send email, so the person above you issues a temporary password (administrator → member, owner → administrator, system administrator → owner), which you change from *My Profile*.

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
npm run db:setup          # creates database, tables, default society, system administrator, sample services
npm run db:migrate        # only for databases created before multi-role support (safe to re-run)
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

### 5. Android app (optional)
The same React app is packaged as an Android app with [Capacitor](https://capacitorjs.com); the project lives in `client/android`. It talks to the same Express server, so keep the backend running.

```bash
cd client
npm run build:android     # builds the web app for Android and copies it into client/android
npm run android           # same, then opens the project in Android Studio
```
In Android Studio, pick an emulator and press **Run ▶**. The app reaches the laptop's server at `http://10.0.2.2:5000/api` (the emulator's name for the laptop). To use a real phone on the same Wi-Fi, set `VITE_API_URL` in `client/.env.android` to `http://<laptop-ip>:5000/api` and run `npm run build:android` again. Web push notifications don't work inside the Android app; notifications still appear in the in-app 🔔 list.

## API reference

All routes are under `/api`. Every route except register and login needs the header `Authorization: Bearer <token>`.

| Method | Route | Who | Purpose |
|---|---|---|---|
| POST | `/auth/register` | public | `role: member` (needs `society_id`) or `role: owner` (creates a pending society). Admin sign-up is refused |
| POST | `/auth/login` | public | `{ email (or phone), password, role }`; refuses a role mismatch. Returns `{ token, user }` |
| GET | `/societies` | public | Active societies, for member sign-up |
| GET / PUT | `/societies/mine` | any / owner | View / edit own society profile |
| GET / POST | `/admins` | owner | List / create administrators of own society |
| PATCH | `/admins/:id/status` | owner | `active` / `inactive` |
| POST | `/admins/:id/reset-password` | owner | Returns a temporary password |
| GET | `/owners?status=` | system admin | Owner registrations with verification details |
| POST | `/owners/:id/approve`, `/owners/:id/reject`, `/owners/:id/reset-password` | system admin | Verify owners |
| GET/PUT | `/auth/me` | any | View / edit own profile, change password |
| PUT | `/auth/fcm-token` | any | Save this device's FCM token |
| GET | `/residents?status=&q=` | admin, owner | List / search members of own society |
| POST | `/residents/:id/reset-password` | admin | Returns a temporary password |
| PUT | `/residents/:id` | admin | Edit resident record |
| PATCH | `/residents/:id/status` | admin | `pending` / `active` / `inactive` |
| DELETE | `/residents/:id` | admin | Remove resident |
| GET/POST | `/complaints` | any (POST: members) | Members see their own; admins and owners see their society's |
| PATCH | `/complaints/:id` | admin | status, priority, admin_remarks |
| DELETE | `/complaints/:id` | its member (if open) / admin | Withdraw |
| GET/POST | `/maintenance` | any | Same pattern as complaints |
| PATCH | `/maintenance/:id` | admin | status, scheduled_date, assigned_to, admin_remarks |
| DELETE | `/maintenance/:id` | its member (if pending) / admin | Cancel |
| GET | `/announcements` | any | Pinned first; residents only see unexpired |
| POST/PUT/DELETE | `/announcements[/:id]` | admin | Posting one notifies all residents |
| GET | `/services` | any | Service directory |
| POST/PUT/DELETE | `/services[/:id]` | admin | Manage directory |
| POST | `/services/:id/book` | any | Book a service |
| GET | `/services/bookings` | any | Own bookings / all (admin) |
| PATCH | `/services/bookings/:id` | admin, or its member to cancel | Change booking status |
| GET | `/notifications` | any | Last 50 notifications |
| PATCH | `/notifications/:id/read`, `/notifications/read-all` | any | Mark read |
| GET | `/dashboard/stats` | any | Counts for dashboard cards |

## Database tables

`societies`, `users` (members, owners, admins; each linked to a society), `complaints`, `maintenance_requests`, `announcements`, `services`, `service_bookings`, `notifications`. See [server/db/schema.sql](server/db/schema.sql).

## UI design (Figma)

The screen designs live in Figma: https://www.figma.com/design/KUYcRjt8uLImP3Yu3nGzq6
They were captured from the running app with demo data loaded, as editable frames: desktop screens (1440 px) grouped into Authentication, Core screens and Services & management, plus a Mobile section with 9 phone screens (375 px) from the resident's view.

## Security notes

- Every request re-reads the user's role, status and society from the database, so a deactivated account or a changed role takes effect immediately; the role stored in the browser is only used to choose which screen to show.
- Every query is limited to the signed-in user's society, so one society never sees another's members, complaints, announcements or services.
- The app doesn't use Firebase Authentication or Firestore (Firebase is only used for push notifications), so there are no Firestore security rules to set: all permission checks live in the Express API (`server/src/middleware/auth.js` and each route).
