import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth, requireAdmin, isStaff } from '../middleware/auth.js';
import { wrap, httpError, requireFields, pickUpdate } from '../utils/http.js';
import { notifyAdmins, notifyUsers } from '../utils/notify.js';

const router = Router();
router.use(requireAuth);

const SERVICE_FIELDS = ['name', 'category', 'provider_name', 'phone', 'description', 'available_hours', 'is_active'];
const BOOKING_SELECT = `SELECT b.*, s.name AS service_name, s.provider_name, u.name AS resident_name, u.house_no
                        FROM service_bookings b
                        JOIN services s ON s.id = b.service_id
                        JOIN users u ON u.id = b.user_id`;

async function findService(id, user) {
  const [[s]] = await pool.query('SELECT * FROM services WHERE id = ? AND society_id = ?', [id, user.society_id]);
  if (!s) throw httpError(404, 'Service not found');
  return s;
}

// ----- Bookings (declared before /:id routes so "bookings" isn't read as an id) -----

// Members see their own bookings; administrators and owners see their society's
router.get('/bookings', wrap(async (req, res) => {
  const staff = isStaff(req.user);
  const [rows] = await pool.query(
    `${BOOKING_SELECT} WHERE ${staff ? 's.society_id = ?' : 'b.user_id = ?'} ORDER BY b.created_at DESC`,
    [staff ? req.user.society_id : req.user.id]
  );
  res.json(rows);
}));

router.patch('/bookings/:id', wrap(async (req, res) => {
  const { status } = req.body;
  if (!['requested', 'confirmed', 'completed', 'cancelled'].includes(status)) throw httpError(400, 'Invalid status');
  const [[b]] = await pool.query(`${BOOKING_SELECT} WHERE b.id = ? AND s.society_id = ?`, [req.params.id, req.user.society_id]);
  if (!b) throw httpError(404, 'Booking not found');
  // Administrators manage bookings; members may only cancel their own
  const allowed = req.user.role === 'admin' || (b.user_id === req.user.id && status === 'cancelled');
  if (!allowed) throw httpError(403, 'Not allowed');
  await pool.query('UPDATE service_bookings SET status = ? WHERE id = ?', [status, req.params.id]);
  if (req.user.role === 'admin') {
    notifyUsers([b.user_id], { title: 'Service booking updated', body: `${b.service_name} on ${b.requested_date}: ${status}`, link: '/services' });
  }
  res.json({ ...b, status });
}));

// ----- Services directory (per society) -----

router.get('/', wrap(async (req, res) => {
  const active = isStaff(req.user) ? '' : 'AND is_active = TRUE';
  const [rows] = await pool.query(
    `SELECT * FROM services WHERE society_id = ? ${active} ORDER BY category, name`, [req.user.society_id]);
  res.json(rows);
}));

router.post('/', requireAdmin, wrap(async (req, res) => {
  requireFields(req.body, ['name', 'category']);
  const keys = SERVICE_FIELDS.filter((k) => req.body[k] !== undefined);
  const [r] = await pool.query(
    `INSERT INTO services (${[...keys, 'society_id'].join(', ')}) VALUES (${[...keys, 'society_id'].map(() => '?').join(', ')})`,
    [...keys.map((k) => req.body[k]), req.user.society_id]
  );
  res.status(201).json(await findService(r.insertId, req.user));
}));

router.put('/:id', requireAdmin, wrap(async (req, res) => {
  await findService(req.params.id, req.user);
  const [set, values] = pickUpdate(req.body, SERVICE_FIELDS);
  if (!set) throw httpError(400, 'Nothing to update');
  await pool.query(`UPDATE services SET ${set} WHERE id = ?`, [...values, req.params.id]);
  res.json(await findService(req.params.id, req.user));
}));

router.delete('/:id', requireAdmin, wrap(async (req, res) => {
  await pool.query('DELETE FROM services WHERE id = ? AND society_id = ?', [req.params.id, req.user.society_id]);
  res.json({ ok: true });
}));

// Only members book services, and only their own society's active ones
router.post('/:id/book', wrap(async (req, res) => {
  if (req.user.role !== 'resident') throw httpError(403, 'Only society members can book services');
  requireFields(req.body, ['requested_date']);
  const svc = await findService(req.params.id, req.user).catch(() => null);
  if (!svc || !svc.is_active) throw httpError(404, 'Service not available');
  const [r] = await pool.query(
    'INSERT INTO service_bookings (service_id, user_id, requested_date, notes) VALUES (?, ?, ?, ?)',
    [svc.id, req.user.id, req.body.requested_date, req.body.notes || null]
  );
  notifyAdmins(req.user.society_id, { title: 'New service booking', body: `${req.user.name} booked ${svc.name} for ${req.body.requested_date}`, link: '/services' });
  const [rows] = await pool.query(`${BOOKING_SELECT} WHERE b.id = ?`, [r.insertId]);
  res.status(201).json(rows[0]);
}));

export default router;
