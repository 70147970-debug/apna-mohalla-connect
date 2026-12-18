import { Router } from 'express';
import pool from '../config/db.js';
import { requireAuth, isStaff } from '../middleware/auth.js';
import { wrap } from '../utils/http.js';

const router = Router();
router.use(requireAuth);

// Counts and role-tailored widgets. Members: their own items. Administrators and owners:
// their whole society. Owners also get administrator counts; the system administrator
// also gets the number of owner registrations waiting for verification.
router.get('/stats', wrap(async (req, res) => {
  const staff = isStaff(req.user);
  const sid = req.user.society_id;
  // Filters complaints/maintenance (alias x) and bookings (alias x) through their author's society
  const scope = staff ? 'JOIN users su ON su.id = x.user_id WHERE su.society_id = ?' : 'WHERE x.user_id = ?';
  const p = [staff ? sid : req.user.id];

  const [[c]] = await pool.query(
    `SELECT SUM(x.status = 'open') AS open, SUM(x.status = 'in_progress') AS in_progress,
            SUM(x.status IN ('resolved','closed')) AS resolved, COUNT(*) AS total FROM complaints x ${scope}`, p);
  const [[m]] = await pool.query(
    `SELECT SUM(x.status = 'pending') AS pending, SUM(x.status IN ('scheduled','in_progress')) AS active,
            SUM(x.status = 'completed') AS completed, COUNT(*) AS total FROM maintenance_requests x ${scope}`, p);
  const [[a]] = await pool.query(
    `SELECT COUNT(*) AS total FROM announcements WHERE society_id = ? AND (expires_at IS NULL OR expires_at >= CURDATE())`, [sid]);
  const [[b]] = await pool.query(
    `SELECT SUM(x.status = 'requested') AS requested, SUM(x.status = 'confirmed') AS confirmed,
            SUM(x.status = 'completed') AS completed FROM service_bookings x ${scope}`, p);
  const [[notif]] = await pool.query(
    `SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = FALSE`, [req.user.id]);

  const stats = {
    complaints: c,
    maintenance: m,
    announcements: a.total,
    bookings: b,
    unreadNotifications: notif.unread,
  };

  if (staff) {
    const [[r]] = await pool.query(
      `SELECT SUM(status = 'active') AS active, SUM(status = 'pending') AS pending,
              SUM(status = 'inactive') AS inactive, COALESCE(SUM(CASE WHEN status = 'active' THEN family_members ELSE 0 END), 0) AS family_total
       FROM users WHERE role = 'resident' AND society_id = ?`, [sid]);
    const [pendingResidents] = await pool.query(
      `SELECT id, name, email, phone, block, house_no, family_members, created_at
       FROM users WHERE role = 'resident' AND status = 'pending' AND society_id = ? ORDER BY created_at DESC LIMIT 5`, [sid]);
    const [recentComplaints] = await pool.query(
      `SELECT c.id, c.title, c.category, c.priority, c.status, c.created_at, u.name AS resident_name, u.block, u.house_no
       FROM complaints c JOIN users u ON u.id = c.user_id
       WHERE c.status IN ('open', 'in_progress') AND u.society_id = ?
       ORDER BY FIELD(c.priority, 'high', 'medium', 'low'), c.created_at DESC LIMIT 5`, [sid]);
    const [recentMaintenance] = await pool.query(
      `SELECT m.id, m.title, m.type, m.status, m.preferred_date, m.scheduled_date, m.assigned_to, u.name AS resident_name, u.block, u.house_no
       FROM maintenance_requests m JOIN users u ON u.id = m.user_id
       WHERE m.status IN ('pending', 'scheduled', 'in_progress') AND u.society_id = ?
       ORDER BY m.created_at DESC LIMIT 5`, [sid]);
    const [categoryBreakdown] = await pool.query(
      `SELECT c.category, COUNT(*) AS count FROM complaints c JOIN users u ON u.id = c.user_id
       WHERE u.society_id = ? GROUP BY c.category ORDER BY count DESC`, [sid]);

    stats.residents = r;
    stats.pendingResidents = pendingResidents;
    stats.recentComplaints = recentComplaints;
    stats.recentMaintenance = recentMaintenance;
    stats.categoryBreakdown = categoryBreakdown;

    if (req.user.role === 'owner') {
      const [[ad]] = await pool.query(
        `SELECT SUM(status = 'active') AS active, SUM(status = 'inactive') AS inactive
         FROM users WHERE role = 'admin' AND society_id = ?`, [sid]);
      stats.admins = ad;
    }
    if (req.user.is_superadmin) {
      const [[po]] = await pool.query(`SELECT COUNT(*) AS n FROM users WHERE role = 'owner' AND status = 'pending'`);
      stats.pendingOwners = po.n;
    }
  } else {
    const [[svc]] = await pool.query(`SELECT COUNT(*) AS active FROM services WHERE is_active = TRUE AND society_id = ?`, [sid]);
    const [recentComplaints] = await pool.query(
      `SELECT id, title, category, priority, status, admin_remarks, created_at
       FROM complaints WHERE user_id = ? ORDER BY created_at DESC LIMIT 4`, [req.user.id]);
    const [recentMaintenance] = await pool.query(
      `SELECT id, title, type, status, preferred_date, scheduled_date, assigned_to, admin_remarks, created_at
       FROM maintenance_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 4`, [req.user.id]);
    const [recentBookings] = await pool.query(
      `SELECT b.id, b.requested_date, b.status, s.name AS service_name, s.provider_name
       FROM service_bookings b JOIN services s ON s.id = b.service_id
       WHERE b.user_id = ? ORDER BY b.created_at DESC LIMIT 4`, [req.user.id]);

    stats.activeServices = svc.active;
    stats.recentComplaints = recentComplaints;
    stats.recentMaintenance = recentMaintenance;
    stats.recentBookings = recentBookings;
  }

  // SUM() returns strings/null from MySQL — normalise to numbers
  res.json(JSON.parse(JSON.stringify(stats), (_k, v) => (v === null ? 0 : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v)));
}));

export default router;
