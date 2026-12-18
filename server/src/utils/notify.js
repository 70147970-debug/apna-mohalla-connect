import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import admin from 'firebase-admin';
import pool from '../config/db.js';

let messaging = null;
// Resolve a relative path against the server folder, so it works whatever directory node starts in
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const saPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH
  ? path.resolve(serverRoot, process.env.FIREBASE_SERVICE_ACCOUNT_PATH)
  : null;
if (saPath && fs.existsSync(saPath)) {
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(fs.readFileSync(saPath, 'utf8'))) });
  messaging = admin.messaging();
  console.log('✔ Firebase Cloud Messaging enabled');
  // firebase-admin can throw a network error from inside its HTTP/2 connection (outside our
  // try/catch) when the internet drops. Log it instead of letting it crash the whole API;
  // anything else still crashes as usual.
  process.on('uncaughtException', (err) => {
    if (err?.codePrefix === 'app' && err?.errorInfo?.code === 'app/network-error') {
      console.warn('FCM network error (push skipped):', err.message);
      return;
    }
    console.error(err);
    process.exit(1);
  });
} else if (saPath) {
  console.warn(`• FCM key file not found at ${saPath} — notifications are saved in-app only`);
} else {
  console.log('• FCM not configured — notifications are saved in-app only');
}

/**
 * Save an in-app notification for each user and send an FCM push to those with a device token.
 * Never throws: a failed push must not break the request that triggered it.
 */
export async function notifyUsers(userIds, { title, body, link = '/' }) {
  if (!userIds.length) return;
  try {
    await pool.query('INSERT INTO notifications (user_id, title, body, link) VALUES ?', [
      userIds.map((id) => [id, title, body, link]),
    ]);
    if (!messaging) return;
    const [rows] = await pool.query(
      'SELECT fcm_token FROM users WHERE id IN (?) AND fcm_token IS NOT NULL',
      [userIds]
    );
    const tokens = rows.map((r) => r.fcm_token);
    if (!tokens.length) return;
    // Data-only message: the service worker shows it and opens `link` on click.
    // (FCM's own fcmOptions.link must be an absolute https URL, which breaks on http://localhost.)
    const res = await messaging.sendEachForMulticast({
      tokens,
      data: { title, body: body || '', link },
      webpush: { headers: { Urgency: 'high' } },
    });
    if (res.failureCount) {
      console.warn(`FCM: ${res.failureCount}/${tokens.length} failed:`,
        [...new Set(res.responses.filter((r) => r.error).map((r) => r.error.code))].join(', '));
    }
    // Clear tokens Firebase says are dead so we stop sending to them
    const dead = tokens.filter((_, i) =>
      res.responses[i].error?.code === 'messaging/registration-token-not-registered'
    );
    if (dead.length) await pool.query('UPDATE users SET fcm_token = NULL WHERE fcm_token IN (?)', [dead]);
  } catch (err) {
    console.error('notifyUsers failed:', err.message);
  }
}

export const pushEnabled = () => Boolean(messaging);

// The helpers below only reach people in ONE society. They never throw.
async function notifyWhere(where, params, payload) {
  try {
    const [rows] = await pool.query(`SELECT id FROM users WHERE status = 'active' AND ${where}`, params);
    return notifyUsers(rows.map((r) => r.id), payload);
  } catch (err) {
    console.error('notify failed:', err.message);
  }
}

export const notifyAdmins = (societyId, payload) =>
  notifyWhere(`role = 'admin' AND society_id = ?`, [societyId], payload);

export const notifyAllResidents = (societyId, payload) =>
  notifyWhere(`role = 'resident' AND society_id = ?`, [societyId], payload);

/** System administrator(s): told about new society-owner registrations. */
export const notifySuperadmins = (payload) => notifyWhere('is_superadmin = TRUE', [], payload);
