import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth, requireAdmin, isStaff } from '../middleware/auth.js';
import { wrap, httpError, requireFields, pickUpdate } from '../utils/http.js';
import { notifyAdmins, notifyUsers } from '../utils/notify.js';

const router = Router();
router.use(requireAuth);

const SELECT = `SELECT c.*, u.name AS resident_name, u.house_no, u.block
                FROM complaints c JOIN users u ON u.id = c.user_id`;

// A complaint in the signed-in user's society, or 404
async function findInSociety(id, user) {
  const [[c]] = await pool.query(`${SELECT} WHERE c.id = ? AND u.society_id = ?`, [id, user.society_id]);
  if (!c) throw httpError(404, 'Complaint not found');
  return c;
}

// Members see their own complaints; administrators and owners see their whole society. Optional ?status=
router.get('/', wrap(async (req, res) => {
  const where = [];
  const params = [];
  if (isStaff(req.user)) { where.push('u.society_id = ?'); params.push(req.user.society_id); }
  else { where.push('c.user_id = ?'); params.push(req.user.id); }
  if (req.query.status) { where.push('c.status = ?'); params.push(req.query.status); }
  const [rows] = await pool.query(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY c.created_at DESC`, params);
  res.json(rows);
}));

// Only members file complaints
router.post('/', wrap(async (req, res) => {
  if (req.user.role !== 'resident') throw httpError(403, 'Only society members can file complaints');
  requireFields(req.body, ['title', 'description']);
  const { title, description, category = 'other', priority = 'medium' } = req.body;
  const [r] = await pool.query(
    'INSERT INTO complaints (user_id, title, description, category, priority) VALUES (?, ?, ?, ?, ?)',
    [req.user.id, title, description, category, priority]
  );
  notifyAdmins(req.user.society_id, { title: 'New complaint', body: `${req.user.name}: ${title}`, link: '/complaints' });
  const [rows] = await pool.query(`${SELECT} WHERE c.id = ?`, [r.insertId]);
  res.status(201).json(rows[0]);
}));

// Administrator updates status/priority/remarks; the member is notified
router.patch('/:id', requireAdmin, wrap(async (req, res) => {
  await findInSociety(req.params.id, req.user);
  const [set, values] = pickUpdate(req.body, ['status', 'priority', 'admin_remarks']);
  if (!set) throw httpError(400, 'Nothing to update');
  await pool.query(`UPDATE complaints SET ${set} WHERE id = ?`, [...values, req.params.id]);
  const c = await findInSociety(req.params.id, req.user);
  notifyUsers([c.user_id], {
    title: 'Complaint updated',
    body: `"${c.title}" is now ${c.status.replace('_', ' ')}`,
    link: '/complaints',
  });
  res.json(c);
}));

// Members may withdraw their own complaint while it is still open; administrators may delete any in their society
router.delete('/:id', wrap(async (req, res) => {
  const c = await findInSociety(req.params.id, req.user);
  const allowed = req.user.role === 'admin' || (c.user_id === req.user.id && c.status === 'open');
  if (!allowed) throw httpError(403, 'You can only withdraw your own open complaints');
  await pool.query('DELETE FROM complaints WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

export default router;
