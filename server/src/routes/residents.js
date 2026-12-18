import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth, requireAdmin, requireRole } from '../middleware/auth.js';
import { wrap, httpError, pickUpdate } from '../utils/http.js';
import { notifyUsers } from '../utils/notify.js';
import { resetToTemporaryPassword } from '../utils/password.js';

// Members of the signed-in user's society. Owners may view; only administrators change.
const router = Router();
router.use(requireAuth, requireRole('admin', 'owner'));

const FIELDS = 'id, name, email, phone, role, block, house_no, family_members, status, created_at';
const MINE = `role = 'resident' AND society_id = ?`;

// GET /api/residents?status=pending&q=ali
router.get('/', wrap(async (req, res) => {
  const where = [MINE];
  const params = [req.user.society_id];
  if (req.query.status) { where.push('status = ?'); params.push(req.query.status); }
  if (req.query.q) {
    where.push('(name LIKE ? OR email LIKE ? OR house_no LIKE ? OR phone LIKE ?)');
    const like = `%${req.query.q}%`;
    params.push(like, like, like, like);
  }
  const [rows] = await pool.query(
    `SELECT ${FIELDS} FROM users WHERE ${where.join(' AND ')} ORDER BY created_at DESC`, params
  );
  res.json(rows);
}));

router.put('/:id', requireAdmin, wrap(async (req, res) => {
  const [set, values] = pickUpdate(req.body, ['name', 'phone', 'block', 'house_no', 'family_members']);
  if (!set) throw httpError(400, 'Nothing to update');
  const [r] = await pool.query(`UPDATE users SET ${set} WHERE id = ? AND ${MINE}`, [...values, req.params.id, req.user.society_id]);
  if (!r.affectedRows) throw httpError(404, 'Resident not found');
  const [rows] = await pool.query(`SELECT ${FIELDS} FROM users WHERE id = ?`, [req.params.id]);
  res.json(rows[0]);
}));

// Approve / deactivate a resident
router.patch('/:id/status', requireAdmin, wrap(async (req, res) => {
  const { status } = req.body;
  if (!['pending', 'active', 'inactive'].includes(status)) throw httpError(400, 'Invalid status');
  const [r] = await pool.query(`UPDATE users SET status = ? WHERE id = ? AND ${MINE}`, [status, req.params.id, req.user.society_id]);
  if (!r.affectedRows) throw httpError(404, 'Resident not found');
  if (status === 'active') {
    notifyUsers([Number(req.params.id)], { title: 'Account approved', body: 'Welcome to Apna Mohalla Connect!', link: '/' });
  }
  res.json({ ok: true });
}));

// "Forgot password" for members: the administrator gives them a temporary password
router.post('/:id/reset-password', requireAdmin, wrap(async (req, res) => {
  const [[r]] = await pool.query(`SELECT id FROM users WHERE id = ? AND ${MINE}`, [req.params.id, req.user.society_id]);
  if (!r) throw httpError(404, 'Resident not found');
  res.json({ temporaryPassword: await resetToTemporaryPassword(r.id) });
}));

router.delete('/:id', requireAdmin, wrap(async (req, res) => {
  const [r] = await pool.query(`DELETE FROM users WHERE id = ? AND ${MINE}`, [req.params.id, req.user.society_id]);
  if (!r.affectedRows) throw httpError(404, 'Resident not found');
  res.json({ ok: true });
}));

export default router;
