import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { wrap } from '../utils/http.js';

const router = Router();
router.use(requireAuth);

// Counts for the dashboard cards. Admin = whole society, resident = own items.
router.get('/stats', wrap(async (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const own = isAdmin ? '' : 'AND user_id = ?';
  const p = isAdmin ? [] : [req.user.id];

  const [[c]] = await pool.query(
    `SELECT SUM(status = 'open') AS open, SUM(status = 'in_progress') AS in_progress,
            SUM(status IN ('resolved','closed')) AS resolved FROM complaints WHERE 1 ${own}`, p);
  const [[m]] = await pool.query(
    `SELECT SUM(status = 'pending') AS pending, SUM(status IN ('scheduled','in_progress')) AS active,
            SUM(status = 'completed') AS completed FROM maintenance_requests WHERE 1 ${own}`, p);
  const [[a]] = await pool.query(
    `SELECT COUNT(*) AS total FROM announcements WHERE expires_at IS NULL OR expires_at >= CURDATE()`);

  const stats = { complaints: c, maintenance: m, announcements: a.total };
  if (isAdmin) {
    const [[r]] = await pool.query(
      `SELECT SUM(status = 'active') AS active, SUM(status = 'pending') AS pending
       FROM users WHERE role = 'resident'`);
    stats.residents = r;
  }
  // SUM() returns strings/null from MySQL — normalise to numbers
  res.json(JSON.parse(JSON.stringify(stats), (_k, v) => (v === null ? 0 : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v)));
}));

export default router;
