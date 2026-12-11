import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { wrap, httpError, requireFields, pickUpdate } from '../utils/http.js';
import { notifyAdmins, notifyUsers } from '../utils/notify.js';

const router = Router();
router.use(requireAuth);

const SELECT = `SELECT c.*, u.name AS resident_name, u.house_no, u.block
                FROM complaints c JOIN users u ON u.id = c.user_id`;

// Residents see their own complaints; admins see all. Optional ?status=
router.get('/', wrap(async (req, res) => {
  const where = [];
  const params = [];
  if (req.user.role !== 'admin') { where.push('c.user_id = ?'); params.push(req.user.id); }
  if (req.query.status) { where.push('c.status = ?'); params.push(req.query.status); }
  const [rows] = await pool.query(
    `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.created_at DESC`, params
  );
  res.json(rows);
}));

router.post('/', wrap(async (req, res) => {
  requireFields(req.body, ['title', 'description']);
  const { title, description, category = 'other', priority = 'medium' } = req.body;
  const [r] = await pool.query(
    'INSERT INTO complaints (user_id, title, description, category, priority) VALUES (?, ?, ?, ?, ?)',
    [req.user.id, title, description, category, priority]
  );
  notifyAdmins({ title: 'New complaint', body: `${req.user.name}: ${title}`, link: '/complaints' });
  const [rows] = await pool.query(`${SELECT} WHERE c.id = ?`, [r.insertId]);
  res.status(201).json(rows[0]);
}));

// Admin updates status/priority/remarks; the resident is notified
router.patch('/:id', wrap(async (req, res) => {
  if (req.user.role !== 'admin') throw httpError(403, 'Admins only');
  const [set, values] = pickUpdate(req.body, ['status', 'priority', 'admin_remarks']);
  if (!set) throw httpError(400, 'Nothing to update');
  const [r] = await pool.query(`UPDATE complaints SET ${set} WHERE id = ?`, [...values, req.params.id]);
  if (!r.affectedRows) throw httpError(404, 'Complaint not found');
  const [rows] = await pool.query(`${SELECT} WHERE c.id = ?`, [req.params.id]);
  const c = rows[0];
  notifyUsers([c.user_id], {
    title: 'Complaint updated',
    body: `"${c.title}" is now ${c.status.replace('_', ' ')}`,
    link: '/complaints',
  });
  res.json(c);
}));

// Residents may withdraw their own complaint while it is still open; admins may delete any
router.delete('/:id', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT user_id, status FROM complaints WHERE id = ?', [req.params.id]);
  const c = rows[0];
  if (!c) throw httpError(404, 'Complaint not found');
  if (req.user.role !== 'admin' && (c.user_id !== req.user.id || c.status !== 'open')) {
    throw httpError(403, 'You can only withdraw your own open complaints');
  }
  await pool.query('DELETE FROM complaints WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

export default router;
