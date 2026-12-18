import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth, requireAdmin, isStaff } from '../middleware/auth.js';
import { wrap, httpError, requireFields, pickUpdate } from '../utils/http.js';
import { notifyAdmins, notifyUsers } from '../utils/notify.js';

const router = Router();
router.use(requireAuth);

const SELECT = `SELECT m.*, u.name AS resident_name, u.house_no, u.block
                FROM maintenance_requests m JOIN users u ON u.id = m.user_id`;

async function findInSociety(id, user) {
  const [[m]] = await pool.query(`${SELECT} WHERE m.id = ? AND u.society_id = ?`, [id, user.society_id]);
  if (!m) throw httpError(404, 'Request not found');
  return m;
}

// Members see their own requests; administrators and owners see their whole society
router.get('/', wrap(async (req, res) => {
  const where = [];
  const params = [];
  if (isStaff(req.user)) { where.push('u.society_id = ?'); params.push(req.user.society_id); }
  else { where.push('m.user_id = ?'); params.push(req.user.id); }
  if (req.query.status) { where.push('m.status = ?'); params.push(req.query.status); }
  const [rows] = await pool.query(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY m.created_at DESC`, params);
  res.json(rows);
}));

router.post('/', wrap(async (req, res) => {
  if (req.user.role !== 'resident') throw httpError(403, 'Only society members can request maintenance');
  requireFields(req.body, ['title', 'description']);
  const { title, description, type = 'other', preferred_date } = req.body;
  const [r] = await pool.query(
    'INSERT INTO maintenance_requests (user_id, title, description, type, preferred_date) VALUES (?, ?, ?, ?, ?)',
    [req.user.id, title, description, type, preferred_date || null]
  );
  notifyAdmins(req.user.society_id, { title: 'New maintenance request', body: `${req.user.name}: ${title}`, link: '/maintenance' });
  const [rows] = await pool.query(`${SELECT} WHERE m.id = ?`, [r.insertId]);
  res.status(201).json(rows[0]);
}));

// Administrator schedules / assigns / changes status
router.patch('/:id', requireAdmin, wrap(async (req, res) => {
  await findInSociety(req.params.id, req.user);
  const [set, values] = pickUpdate(req.body, ['status', 'scheduled_date', 'assigned_to', 'admin_remarks']);
  if (!set) throw httpError(400, 'Nothing to update');
  await pool.query(`UPDATE maintenance_requests SET ${set} WHERE id = ?`, [...values, req.params.id]);
  const m = await findInSociety(req.params.id, req.user);
  const when = m.scheduled_date ? ` (scheduled ${m.scheduled_date})` : '';
  notifyUsers([m.user_id], {
    title: 'Maintenance request updated',
    body: `"${m.title}" is now ${m.status.replace('_', ' ')}${when}`,
    link: '/maintenance',
  });
  res.json(m);
}));

router.delete('/:id', wrap(async (req, res) => {
  const m = await findInSociety(req.params.id, req.user);
  const allowed = req.user.role === 'admin' || (m.user_id === req.user.id && m.status === 'pending');
  if (!allowed) throw httpError(403, 'You can only cancel your own pending requests');
  await pool.query('DELETE FROM maintenance_requests WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

export default router;
