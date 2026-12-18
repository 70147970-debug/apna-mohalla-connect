// System administrator verifies Society Owner registrations (and the societies they create).
import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth, requireSuperadmin } from '../middleware/auth.js';
import { wrap, httpError } from '../utils/http.js';
import { notifyUsers } from '../utils/notify.js';
import { resetToTemporaryPassword } from '../utils/password.js';

const router = Router();
router.use(requireAuth, requireSuperadmin);

const SELECT = `SELECT u.id, u.name, u.email, u.phone, u.status, u.created_at, u.society_id,
                       s.name AS society_name, s.address AS society_address, s.registry_no, s.owner_cnic,
                       s.status AS society_status
                FROM users u JOIN societies s ON s.id = u.society_id
                WHERE u.role = 'owner'`;

async function findOwner(id) {
  const [[o]] = await pool.query(`${SELECT} AND u.id = ?`, [id]);
  if (!o) throw httpError(404, 'Owner not found');
  return o;
}

// ?status=pending|active|inactive
router.get('/', wrap(async (req, res) => {
  const filter = req.query.status ? 'AND u.status = ?' : '';
  const [rows] = await pool.query(`${SELECT} ${filter} ORDER BY (u.status = 'pending') DESC, u.created_at DESC`,
    req.query.status ? [req.query.status] : []);
  res.json(rows);
}));

// Ownership verified: activate the owner and their society
router.post('/:id/approve', wrap(async (req, res) => {
  const o = await findOwner(req.params.id);
  await pool.query(`UPDATE users SET status = 'active' WHERE id = ?`, [o.id]);
  await pool.query(`UPDATE societies SET status = 'active' WHERE id = ?`, [o.society_id]);
  notifyUsers([o.id], { title: 'Ownership verified', body: `${o.society_name} is now active on Apna Mohalla Connect`, link: '/' });
  res.json(await findOwner(o.id));
}));

// Ownership could not be verified: reject the society, keep the owner from signing in
router.post('/:id/reject', wrap(async (req, res) => {
  const o = await findOwner(req.params.id);
  await pool.query(`UPDATE users SET status = 'inactive' WHERE id = ?`, [o.id]);
  await pool.query(`UPDATE societies SET status = 'rejected' WHERE id = ?`, [o.society_id]);
  res.json(await findOwner(o.id));
}));

router.post('/:id/reset-password', wrap(async (req, res) => {
  const o = await findOwner(req.params.id);
  res.json({ temporaryPassword: await resetToTemporaryPassword(o.id) });
}));

export default router;
