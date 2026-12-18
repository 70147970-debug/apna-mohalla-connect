import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';

/**
 * "Forgot password" without email: someone above the user sets a temporary password,
 * shows it to the user once, and the user changes it from My Profile.
 * Returns the temporary password (never stored in plain text).
 */
export async function resetToTemporaryPassword(userId) {
  const temp = `Am-${crypto.randomBytes(4).toString('hex')}`;
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(temp, 10), userId]);
  return temp;
}
