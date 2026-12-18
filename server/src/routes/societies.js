import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { wrap, httpError, pickUpdate } from '../utils/http.js';

const router = Router();

// Public: active societies, for the member sign-up form
router.get('/', wrap(async (req, res) => {
  const [rows] = await pool.query(`SELECT id, name, address FROM societies WHERE status = 'active' ORDER BY name`);
  res.json(rows);
}));

// The signed-in user's own society
router.get('/mine', requireAuth, wrap(async (req, res) => {
  const [[s]] = await pool.query(
    `SELECT s.id, s.name, s.address, s.registry_no, s.status, s.created_at,
            (SELECT COUNT(*) FROM users WHERE society_id = s.id AND role = 'resident' AND status = 'active') AS members,
            (SELECT COUNT(*) FROM users WHERE society_id = s.id AND role = 'admin' AND status = 'active') AS admins
     FROM societies s WHERE s.id = ?`, [req.user.society_id]);
  if (!s) throw httpError(404, 'You are not linked to a society');
  res.json(s);
}));

// Owner edits the society profile (name and address)
router.put('/mine', requireAuth, requireRole('owner'), wrap(async (req, res) => {
  const [set, values] = pickUpdate(req.body, ['name', 'address']);
  if (!set) throw httpError(400, 'Nothing to update');
  if (req.body.name !== undefined && !String(req.body.name).trim()) throw httpError(400, 'Society name is required');
  await pool.query(`UPDATE societies SET ${set} WHERE id = ?`, [...values, req.user.society_id]);
  const [[s]] = await pool.query('SELECT id, name, address, registry_no, status FROM societies WHERE id = ?', [req.user.society_id]);
  res.json(s);
}));

export default router;
