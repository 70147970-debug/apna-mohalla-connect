import jwt from 'jsonwebtoken';
import pool from '../config/db.js';

// Roles: resident = Society Member, owner = Society Owner, admin = Society Administrator
export const ROLES = ['resident', 'owner', 'admin'];

/**
 * Verifies "Authorization: Bearer <token>", then loads the user's CURRENT role, status and
 * society from the database. Permissions never come from the token or the browser alone, so
 * a role change or deactivation takes effect on the very next request.
 * Sets req.user = { id, name, role, status, society_id, is_superadmin }.
 */
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Not logged in' });
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Session expired, please log in again' });
  }
  try {
    const [rows] = await pool.query(
      'SELECT id, name, role, status, society_id, is_superadmin FROM users WHERE id = ?', [payload.id]);
    const user = rows[0];
    if (!user || user.status !== 'active') {
      return res.status(401).json({ message: 'Your account is no longer active, please log in again' });
    }
    user.is_superadmin = Boolean(user.is_superadmin);
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/** Allows only the given roles (after requireAuth). */
export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user?.role)) {
    return res.status(403).json({ message: 'You do not have permission for this' });
  }
  next();
};

export const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'admin') return res.status(403).json({ message: 'Administrators only' });
  next();
};

/** The system administrator, who verifies new society owners. */
export const requireSuperadmin = (req, res, next) => {
  if (req.user?.role !== 'admin' || !req.user.is_superadmin) {
    return res.status(403).json({ message: 'System administrator only' });
  }
  next();
};

/** Admins and owners can VIEW everything in their society; only admins change things. */
export const isStaff = (user) => user.role === 'admin' || user.role === 'owner';

export function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}
