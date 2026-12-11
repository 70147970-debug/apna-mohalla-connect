import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { wrap, httpError, requireFields, pickUpdate } from '../utils/http.js';
import { notifyAdmins, notifyUsers } from '../utils/notify.js';

const router = Router();
router.use(requireAuth);

const SERVICE_FIELDS = ['name', 'category', 'provider_name', 'phone', 'description', 'available_hours', 'is_active'];
const BOOKING_SELECT = `SELECT b.*, s.name AS service_name, s.provider_name, u.name AS resident_name, u.house_no
                        FROM service_bookings b
                        JOIN services s ON s.id = b.service_id
                        JOIN users u ON u.id = b.user_id`;

// ----- Bookings (declared before /:id routes so "bookings" isn't read as an id) -----

router.get('/bookings', wrap(async (req, res) => {
  const mine = req.user.role !== 'admin';
  const [rows] = await pool.query(
    `${BOOKING_SELECT} ${mine ? 'WHERE b.user_id = ?' : ''} ORDER BY b.created_at DESC`,
    mine ? [req.user.id] : []
  );
  res.json(rows);
}));

router.patch('/bookings/:id', wrap(async (req, res) => {
  const { status } = req.body;
  if (!['requested', 'confirmed', 'completed', 'cancelled'].includes(status)) throw httpError(400, 'Invalid status');
  const [rows] = await pool.query(`${BOOKING_SELECT} WHERE b.id = ?`, [req.params.id]);
  const b = rows[0];
  if (!b) throw httpError(404, 'Booking not found');
  // Residents may only cancel their own booking
  if (req.user.role !== 'admin' && (b.user_id !== req.user.id || status !== 'cancelled')) {
    throw httpError(403, 'Not allowed');
  }
  await pool.query('UPDATE service_bookings SET status = ? WHERE id = ?', [status, req.params.id]);
  if (req.user.role === 'admin') {
    notifyUsers([b.user_id], { title: 'Service booking updated', body: `${b.service_name} on ${b.requested_date}: ${status}`, link: '/services' });
  }
  res.json({ ...b, status });
}));

// ----- Services directory -----

router.get('/', wrap(async (req, res) => {
  const where = req.user.role === 'admin' ? '' : 'WHERE is_active = TRUE';
  const [rows] = await pool.query(`SELECT * FROM services ${where} ORDER BY category, name`);
  res.json(rows);
}));

router.post('/', requireAdmin, wrap(async (req, res) => {
  requireFields(req.body, ['name', 'category']);
  const keys = SERVICE_FIELDS.filter((k) => req.body[k] !== undefined);
  const [r] = await pool.query(
    `INSERT INTO services (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
    keys.map((k) => req.body[k])
  );
  const [rows] = await pool.query('SELECT * FROM services WHERE id = ?', [r.insertId]);
  res.status(201).json(rows[0]);
}));

router.put('/:id', requireAdmin, wrap(async (req, res) => {
  const [set, values] = pickUpdate(req.body, SERVICE_FIELDS);
  if (!set) throw httpError(400, 'Nothing to update');
  await pool.query(`UPDATE services SET ${set} WHERE id = ?`, [...values, req.params.id]);
  const [rows] = await pool.query('SELECT * FROM services WHERE id = ?', [req.params.id]);
  res.json(rows[0]);
}));

router.delete('/:id', requireAdmin, wrap(async (req, res) => {
  await pool.query('DELETE FROM services WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

router.post('/:id/book', wrap(async (req, res) => {
  requireFields(req.body, ['requested_date']);
  const [svc] = await pool.query('SELECT name FROM services WHERE id = ? AND is_active = TRUE', [req.params.id]);
  if (!svc[0]) throw httpError(404, 'Service not available');
  const [r] = await pool.query(
    'INSERT INTO service_bookings (service_id, user_id, requested_date, notes) VALUES (?, ?, ?, ?)',
    [req.params.id, req.user.id, req.body.requested_date, req.body.notes || null]
  );
  notifyAdmins({ title: 'New service booking', body: `${req.user.name} booked ${svc[0].name} for ${req.body.requested_date}`, link: '/services' });
  const [rows] = await pool.query(`${BOOKING_SELECT} WHERE b.id = ?`, [r.insertId]);
  res.status(201).json(rows[0]);
}));

export default router;
