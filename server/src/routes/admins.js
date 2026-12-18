// Society Owner manages the Administrators of their own society.
// This is the only way an administrator account is created (no public admin sign-up).
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { wrap, httpError, requireFields } from '../utils/http.js';
import { resetToTemporaryPassword } from '../utils/password.js';

const router = Router();
router.use(requireAuth, requireRole('owner'));

const FIELDS = 'id, name, email, phone, status, is_superadmin, created_at';

async function findAdmin(req) {
  const [[a]] = await pool.query(
    `SELECT ${FIELDS} FROM users WHERE id = ? AND role = 'admin' AND society_id = ?`, [req.params.id, req.user.society_id]);
  if (!a) throw httpError(404, 'Administrator not found in your society');
  return a;
}

router.get('/', wrap(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT ${FIELDS} FROM users WHERE role = 'admin' AND society_id = ? ORDER BY created_at DESC`, [req.user.society_id]);
  res.json(rows);
}));

router.post('/', wrap(async (req, res) => {
  requireFields(req.body, ['name', 'email', 'password']);
  const { name, phone, password } = req.body;
  if (String(password).length < 6) throw httpError(400, 'Password must be at least 6 characters');
  const email = String(req.body.email).trim().toLowerCase();
  const [taken] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  if (taken.length) throw httpError(409, 'An account with this email already exists');
  const [r] = await pool.query(
    `INSERT INTO users (name, email, phone, password_hash, role, status, society_id) VALUES (?, ?, ?, ?, 'admin', 'active', ?)`,
    [name, email, phone || null, await bcrypt.hash(password, 10), req.user.society_id]);
  const [[a]] = await pool.query(`SELECT ${FIELDS} FROM users WHERE id = ?`, [r.insertId]);
  res.status(201).json(a);
}));

// Activate / deactivate an administrator
router.patch('/:id/status', wrap(async (req, res) => {
  const { status } = req.body;
  if (!['active', 'inactive'].includes(status)) throw httpError(400, 'Invalid status');
  const a = await findAdmin(req);
  if (a.is_superadmin) throw httpError(403, 'The system administrator cannot be changed here');
  await pool.query('UPDATE users SET status = ? WHERE id = ?', [status, a.id]);
  res.json({ ...a, status });
}));

router.post('/:id/reset-password', wrap(async (req, res) => {
  const a = await findAdmin(req);
  if (a.is_superadmin) throw httpError(403, 'The system administrator cannot be changed here');
  res.json({ temporaryPassword: await resetToTemporaryPassword(a.id) });
}));

export default router;
