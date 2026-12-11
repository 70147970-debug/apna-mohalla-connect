import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { wrap, httpError, requireFields, pickUpdate } from '../utils/http.js';
import { notifyAllResidents } from '../utils/notify.js';

const router = Router();
router.use(requireAuth);

const SELECT = `SELECT a.*, u.name AS author FROM announcements a LEFT JOIN users u ON u.id = a.created_by`;

// Residents only see unexpired announcements; admins see everything
router.get('/', wrap(async (req, res) => {
  const where = req.user.role === 'admin' ? '' : 'WHERE a.expires_at IS NULL OR a.expires_at >= CURDATE()';
  const [rows] = await pool.query(`${SELECT} ${where} ORDER BY a.is_pinned DESC, a.created_at DESC`);
  res.json(rows);
}));

router.post('/', requireAdmin, wrap(async (req, res) => {
  requireFields(req.body, ['title', 'body']);
  const { title, body, is_pinned = false, expires_at } = req.body;
  const [r] = await pool.query(
    'INSERT INTO announcements (title, body, is_pinned, expires_at, created_by) VALUES (?, ?, ?, ?, ?)',
    [title, body, !!is_pinned, expires_at || null, req.user.id]
  );
  notifyAllResidents({ title: `📢 ${title}`, body: body.slice(0, 140), link: '/announcements' });
  const [rows] = await pool.query(`${SELECT} WHERE a.id = ?`, [r.insertId]);
  res.status(201).json(rows[0]);
}));

router.put('/:id', requireAdmin, wrap(async (req, res) => {
  const [set, values] = pickUpdate(req.body, ['title', 'body', 'is_pinned', 'expires_at']);
  if (!set) throw httpError(400, 'Nothing to update');
  const [r] = await pool.query(`UPDATE announcements SET ${set} WHERE id = ?`, [...values, req.params.id]);
  if (!r.affectedRows) throw httpError(404, 'Announcement not found');
  const [rows] = await pool.query(`${SELECT} WHERE a.id = ?`, [req.params.id]);
  res.json(rows[0]);
}));

router.delete('/:id', requireAdmin, wrap(async (req, res) => {
  await pool.query('DELETE FROM announcements WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

export default router;
