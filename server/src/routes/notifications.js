import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { wrap } from '../utils/http.js';
import { notifyUsers, pushEnabled } from '../utils/notify.js';

const router = Router();
router.use(requireAuth);

router.get('/', wrap(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', [req.user.id]
  );
  res.json(rows);
}));

// Sends a test notification to yourself (in-app + push to your saved device)
router.post('/test', wrap(async (req, res) => {
  const [[u]] = await pool.query('SELECT fcm_token FROM users WHERE id = ?', [req.user.id]);
  await notifyUsers([req.user.id], {
    title: 'Test notification',
    body: 'Push notifications are working 🎉',
    link: '/notifications',
  });
  res.json({ pushEnabled: pushEnabled(), deviceRegistered: Boolean(u?.fcm_token) });
}));

router.patch('/read-all', wrap(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = TRUE WHERE user_id = ?', [req.user.id]);
  res.json({ ok: true });
}));

router.patch('/:id/read', wrap(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

export default router;
