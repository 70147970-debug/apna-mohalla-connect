import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { wrap, httpError, requireFields, pickUpdate } from '../utils/http.js';
import { notifyAdmins, notifyUsers } from '../utils/notify.js';

const router = Router();
router.use(requireAuth);

const SELECT = `SELECT m.*, u.name AS resident_name, u.house_no, u.block
                FROM maintenance_requests m JOIN users u ON u.id = m.user_id`;

router.get('/', wrap(async (req, res) => {
  const where = [];
  const params = [];
  if (req.user.role !== 'admin') { where.push('m.user_id = ?'); params.push(req.user.id); }
  if (req.query.status) { where.push('m.status = ?'); params.push(req.query.status); }
  const [rows] = await pool.query(
    `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY m.created_at DESC`, params
  );
  res.json(rows);
}));

router.post('/', wrap(async (req, res) => {
  requireFields(req.body, ['title', 'description']);
  const { title, description, type = 'other', preferred_date } = req.body;
  const [r] = await pool.query(
    'INSERT INTO maintenance_requests (user_id, title, description, type, preferred_date) VALUES (?, ?, ?, ?, ?)',
    [req.user.id, title, description, type, preferred_date || null]
  );
  notifyAdmins({ title: 'New maintenance request', body: `${req.user.name}: ${title}`, link: '/maintenance' });
  const [rows] = await pool.query(`${SELECT} WHERE m.id = ?`, [r.insertId]);
  res.status(201).json(rows[0]);
}));

// Admin schedules / assigns / changes status
router.patch('/:id', wrap(async (req, res) => {
  if (req.user.role !== 'admin') throw httpError(403, 'Admins only');
  const [set, values] = pickUpdate(req.body, ['status', 'scheduled_date', 'assigned_to', 'admin_remarks']);
  if (!set) throw httpError(400, 'Nothing to update');
  const [r] = await pool.query(`UPDATE maintenance_requests SET ${set} WHERE id = ?`, [...values, req.params.id]);
  if (!r.affectedRows) throw httpError(404, 'Request not found');
  const [rows] = await pool.query(`${SELECT} WHERE m.id = ?`, [req.params.id]);
  const m = rows[0];
  const when = m.scheduled_date ? ` (scheduled ${m.scheduled_date})` : '';
  notifyUsers([m.user_id], {
    title: 'Maintenance request updated',
    body: `"${m.title}" is now ${m.status.replace('_', ' ')}${when}`,
    link: '/maintenance',
  });
  res.json(m);
}));

router.delete('/:id', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT user_id, status FROM maintenance_requests WHERE id = ?', [req.params.id]);
  const m = rows[0];
  if (!m) throw httpError(404, 'Request not found');
  if (req.user.role !== 'admin' && (m.user_id !== req.user.id || m.status !== 'pending')) {
    throw httpError(403, 'You can only cancel your own pending requests');
  }
  await pool.query('DELETE FROM maintenance_requests WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

export default router;
