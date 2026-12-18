import './config/network.js';
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';

import authRoutes from './routes/auth.js';
import residentRoutes from './routes/residents.js';
import complaintRoutes from './routes/complaints.js';
import maintenanceRoutes from './routes/maintenance.js';
import announcementRoutes from './routes/announcements.js';
import serviceRoutes from './routes/services.js';
import notificationRoutes from './routes/notifications.js';
import dashboardRoutes from './routes/dashboard.js';
import societyRoutes from './routes/societies.js';
import adminRoutes from './routes/admins.js';
import ownerRoutes from './routes/owners.js';

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const app = express();
// The website, plus the Android app (Capacitor serves the app from http://localhost on the phone)
app.use(cors({
  origin: [process.env.CLIENT_URL || 'http://localhost:5173', 'http://localhost', 'https://localhost', 'capacitor://localhost'],
}));
app.use(express.json());
app.use(morgan('dev'));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/residents', residentRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/societies', societyRoutes);
app.use('/api/admins', adminRoutes);
app.use('/api/owners', ownerRoutes);

app.use((_req, res) => res.status(404).json({ message: 'Route not found' }));

// Express 4 needs async errors forwarded; routes use the `wrap` helper for that.
app.use((err, _req, res, _next) => {
  if (!err.status) console.error(err); // expected 4xx errors are already visible in the request log
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Server error' });
});

const port = Number(process.env.PORT || 5000);
app.listen(port, () => console.log(`API running on http://localhost:${port}`));
