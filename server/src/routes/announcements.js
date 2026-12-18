import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth, requireAdmin, isStaff } from '../middleware/auth.js';
import { wrap, httpError, requireFields, pickUpdate } from '../utils/http.js';
import { notifyAllResidents } from '../utils/notify.js';

const router = Router();
router.use(requireAuth);

const SELECT = `SELECT a.*, u.name AS author FROM announcements a LEFT JOIN users u ON u.id = a.created_by`;

async function findInSociety(id, user) {
  const [[a]] = await pool.query(`${SELECT} WHERE a.id = ? AND a.society_id = ?`, [id, user.society_id]);
  if (!a) throw httpError(404, 'Announcement not found');
  return a;
}

// Everyone sees their own society's announcements; members only unexpired ones
router.get('/', wrap(async (req, res) => {
  const expiry = isStaff(req.user) ? '' : 'AND (a.expires_at IS NULL OR a.expires_at >= CURDATE())';
  const [rows] = await pool.query(
    `${SELECT} WHERE a.society_id = ? ${expiry} ORDER BY a.is_pinned DESC, a.created_at DESC`, [req.user.society_id]);
  res.json(rows);
}));

router.post('/', requireAdmin, wrap(async (req, res) => {
  requireFields(req.body, ['title', 'body']);
  const { title, body, is_pinned = false, expires_at } = req.body;
  const [r] = await pool.query(
    'INSERT INTO announcements (title, body, is_pinned, expires_at, created_by, society_id) VALUES (?, ?, ?, ?, ?, ?)',
    [title, body, !!is_pinned, expires_at || null, req.user.id, req.user.society_id]
  );
  notifyAllResidents(req.user.society_id, { title: `📢 ${title}`, body: body.slice(0, 140), link: '/announcements' });
  res.status(201).json(await findInSociety(r.insertId, req.user));
}));

router.put('/:id', requireAdmin, wrap(async (req, res) => {
  await findInSociety(req.params.id, req.user);
  const [set, values] = pickUpdate(req.body, ['title', 'body', 'is_pinned', 'expires_at']);
  if (!set) throw httpError(400, 'Nothing to update');
  await pool.query(`UPDATE announcements SET ${set} WHERE id = ?`, [...values, req.params.id]);
  res.json(await findInSociety(req.params.id, req.user));
}));

router.delete('/:id', requireAdmin, wrap(async (req, res) => {
  await pool.query('DELETE FROM announcements WHERE id = ? AND society_id = ?', [req.params.id, req.user.society_id]);
  res.json({ ok: true });
}));

export default router;
