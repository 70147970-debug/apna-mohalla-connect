import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { wrap, httpError, requireFields, pickUpdate } from '../utils/http.js';
import { notifyAdmins } from '../utils/notify.js';

const router = Router();
const PUBLIC_FIELDS = 'id, name, email, phone, role, block, house_no, family_members, status, created_at';

// Resident self-registration — account stays "pending" until an admin approves it
router.post('/register', wrap(async (req, res) => {
  requireFields(req.body, ['name', 'email', 'password', 'house_no']);
  const { name, email, password, phone, block, house_no, family_members } = req.body;
  if (password.length < 6) throw httpError(400, 'Password must be at least 6 characters');

  const [exists] = await pool.query('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
  if (exists.length) throw httpError(409, 'An account with this email already exists');

  const hash = await bcrypt.hash(password, 10);
  await pool.query(
    `INSERT INTO users (name, email, phone, password_hash, block, house_no, family_members)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [name, email.toLowerCase(), phone || null, hash, block || null, house_no, family_members || 1]
  );
  notifyAdmins({ title: 'New resident registration', body: `${name} (House ${house_no}) is waiting for approval`, link: '/residents' });
  res.status(201).json({ message: 'Registered. An admin will approve your account shortly.' });
}));

router.post('/login', wrap(async (req, res) => {
  requireFields(req.body, ['email', 'password']);
  const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [req.body.email.toLowerCase()]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(req.body.password, user.password_hash))) {
    throw httpError(401, 'Incorrect email or password');
  }
  if (user.status === 'pending') throw httpError(403, 'Your account is waiting for admin approval');
  if (user.status === 'inactive') throw httpError(403, 'Your account has been deactivated');

  const { password_hash, fcm_token, ...safe } = user;
  res.json({ token: signToken(user), user: safe });
}));

router.get('/me', requireAuth, wrap(async (req, res) => {
  const [rows] = await pool.query(`SELECT ${PUBLIC_FIELDS} FROM users WHERE id = ?`, [req.user.id]);
  if (!rows[0]) throw httpError(404, 'User not found');
  res.json(rows[0]);
}));

router.put('/me', requireAuth, wrap(async (req, res) => {
  const [set, values] = pickUpdate(req.body, ['name', 'phone', 'block', 'house_no', 'family_members']);
  if (set) await pool.query(`UPDATE users SET ${set} WHERE id = ?`, [...values, req.user.id]);
  if (req.body.password) {
    if (req.body.password.length < 6) throw httpError(400, 'Password must be at least 6 characters');
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(req.body.password, 10), req.user.id]);
  }
  const [rows] = await pool.query(`SELECT ${PUBLIC_FIELDS} FROM users WHERE id = ?`, [req.user.id]);
  res.json(rows[0]);
}));

// The browser sends its FCM device token here after the user allows notifications
router.put('/fcm-token', requireAuth, wrap(async (req, res) => {
  await pool.query('UPDATE users SET fcm_token = ? WHERE id = ?', [req.body.token || null, req.user.id]);
  res.json({ ok: true });
}));

export default router;
