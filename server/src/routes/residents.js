import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { wrap, httpError, pickUpdate } from '../utils/http.js';
import { notifyUsers } from '../utils/notify.js';

const router = Router();
router.use(requireAuth, requireAdmin);

const FIELDS = 'id, name, email, phone, role, block, house_no, family_members, status, created_at';

// GET /api/residents?status=pending&q=ali
router.get('/', wrap(async (req, res) => {
  const where = [`role = 'resident'`];
  const params = [];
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

router.put('/:id', wrap(async (req, res) => {
  const [set, values] = pickUpdate(req.body, ['name', 'phone', 'block', 'house_no', 'family_members']);
  if (!set) throw httpError(400, 'Nothing to update');
  await pool.query(`UPDATE users SET ${set} WHERE id = ? AND role = 'resident'`, [...values, req.params.id]);
  const [rows] = await pool.query(`SELECT ${FIELDS} FROM users WHERE id = ?`, [req.params.id]);
  res.json(rows[0]);
}));

// Approve / deactivate a resident
router.patch('/:id/status', wrap(async (req, res) => {
  const { status } = req.body;
  if (!['pending', 'active', 'inactive'].includes(status)) throw httpError(400, 'Invalid status');
  const [r] = await pool.query(`UPDATE users SET status = ? WHERE id = ? AND role = 'resident'`, [status, req.params.id]);
  if (!r.affectedRows) throw httpError(404, 'Resident not found');
  if (status === 'active') {
    notifyUsers([Number(req.params.id)], { title: 'Account approved', body: 'Welcome to Apna Mohalla Connect!', link: '/' });
  }
  res.json({ ok: true });
}));

router.delete('/:id', wrap(async (req, res) => {
  const [r] = await pool.query(`DELETE FROM users WHERE id = ? AND role = 'resident'`, [req.params.id]);
  if (!r.affectedRows) throw httpError(404, 'Resident not found');
  res.json({ ok: true });
}));

export default router;
