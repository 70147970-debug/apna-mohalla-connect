import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { wrap, httpError, requireFields, pickUpdate } from '../utils/http.js';
import { notifyAdmins, notifySuperadmins } from '../utils/notify.js';

const router = Router();
const PUBLIC_FIELDS = `u.id, u.name, u.email, u.phone, u.role, u.society_id, u.is_superadmin, u.block, u.house_no,
  u.family_members, u.status, u.created_at, s.name AS society_name, s.address AS society_address`;
const SELECT_ME = `SELECT ${PUBLIC_FIELDS} FROM users u LEFT JOIN societies s ON s.id = u.society_id WHERE u.id = ?`;

// Names used by the app's screens → roles stored in the database
const ROLE_ALIASES = { member: 'resident', resident: 'resident', owner: 'owner', admin: 'admin', administrator: 'admin' };
const ROLE_LABEL = { resident: 'Society Member', owner: 'Society Owner', admin: 'Society Administrator' };

const normEmail = (e) => String(e || '').trim().toLowerCase();
const digits = (p) => String(p || '').replace(/\D/g, '');

async function emailTaken(email) {
  const [rows] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  return rows.length > 0;
}

function checkPassword(password, confirm) {
  if (String(password).length < 6) throw httpError(400, 'Password must be at least 6 characters');
  if (confirm !== undefined && confirm !== password) throw httpError(400, 'Passwords do not match');
}

/**
 * Public registration for Society Members and Society Owners. Both start "pending":
 *  - a member waits for an administrator of the chosen society,
 *  - an owner (and the new society) waits for the system administrator to verify ownership.
 * Administrators can NOT register here: owners create them (see routes/admins.js).
 */
router.post('/register', wrap(async (req, res) => {
  const role = ROLE_ALIASES[req.body.role || 'member'];
  if (!role) throw httpError(400, 'Unknown account type');
  if (role === 'admin') {
    throw httpError(403, 'Administrator accounts cannot be registered publicly. Your society owner creates them.');
  }

  if (role === 'resident') {
    requireFields(req.body, ['name', 'email', 'password', 'society_id', 'house_no']);
    const { name, password, confirm_password, phone, block, house_no, family_members, society_id } = req.body;
    checkPassword(password, confirm_password);
    const email = normEmail(req.body.email);
    if (await emailTaken(email)) throw httpError(409, 'An account with this email already exists');
    const [[society]] = await pool.query(`SELECT id, name FROM societies WHERE id = ? AND status = 'active'`, [society_id]);
    if (!society) throw httpError(400, 'Please choose a valid society');

    await pool.query(
      `INSERT INTO users (name, email, phone, password_hash, role, society_id, block, house_no, family_members)
       VALUES (?, ?, ?, ?, 'resident', ?, ?, ?, ?)`,
      [name, email, phone || null, await bcrypt.hash(password, 10), society.id, block || null, house_no, family_members || 1]
    );
    notifyAdmins(society.id, { title: 'New resident registration', body: `${name} (House ${house_no}) is waiting for approval`, link: '/residents' });
    return res.status(201).json({ message: `Registered with ${society.name}. A society administrator will approve your account shortly.` });
  }

  // Society Owner: creates a new society together with the owner account
  requireFields(req.body, ['name', 'email', 'phone', 'password', 'society_name', 'society_address', 'registry_no', 'owner_cnic']);
  const { name, phone, password, confirm_password, society_name, society_address, registry_no, owner_cnic } = req.body;
  checkPassword(password, confirm_password);
  if (!/^\d{5}-?\d{7}-?\d$/.test(String(owner_cnic).trim())) {
    throw httpError(400, 'CNIC must be 13 digits, e.g. 35202-1234567-1');
  }
  const email = normEmail(req.body.email);
  if (await emailTaken(email)) throw httpError(409, 'An account with this email already exists');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [s] = await conn.query(
      `INSERT INTO societies (name, address, registry_no, owner_cnic) VALUES (?, ?, ?, ?)`,
      [society_name.trim(), society_address.trim(), registry_no.trim(), String(owner_cnic).trim()]
    );
    await conn.query(
      `INSERT INTO users (name, email, phone, password_hash, role, society_id) VALUES (?, ?, ?, ?, 'owner', ?)`,
      [name, email, phone, await bcrypt.hash(password, 10), s.insertId]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  notifySuperadmins({ title: 'New society owner registration', body: `${name} registered ${society_name}. Please verify ownership.`, link: '/owner-requests' });
  res.status(201).json({ message: 'Registration received. The system administrator will verify your ownership details and activate your account.' });
}));

/**
 * Login with email OR phone number. The screen sends the role the user picked; the server
 * checks it against the role stored on the account and refuses a mismatch, so a member can't
 * sign in through the owner or administrator screen (and vice versa).
 */
router.post('/login', wrap(async (req, res) => {
  requireFields(req.body, ['email', 'password']);
  const requestedRole = req.body.role === undefined ? undefined : ROLE_ALIASES[req.body.role];
  if (req.body.role !== undefined && !requestedRole) {
    throw httpError(400, 'Please choose how you want to sign in: Member, Owner or Administrator');
  }

  const id = String(req.body.email).trim();
  let user;
  if (id.includes('@')) {
    [[user]] = await pool.query('SELECT * FROM users WHERE email = ?', [normEmail(id)]);
  } else {
    if (digits(id).length < 7) throw httpError(400, 'Enter a valid email address or phone number');
    const [rows] = await pool.query(
      `SELECT * FROM users WHERE REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '') = ?`, [digits(id)]);
    if (rows.length > 1) throw httpError(400, 'More than one account uses this phone number. Please sign in with your email.');
    user = rows[0];
  }
  if (!user || !(await bcrypt.compare(req.body.password, user.password_hash))) {
    throw httpError(401, 'Incorrect email/phone or password');
  }
  if (requestedRole && user.role !== requestedRole) {
    throw httpError(403,
      `This is a ${ROLE_LABEL[user.role]} account, so it can't sign in as ${ROLE_LABEL[requestedRole]}. ` +
      `Please go back and choose "${ROLE_LABEL[user.role]}".`);
  }
  if (user.status === 'pending') {
    throw httpError(403, user.role === 'owner'
      ? 'Your owner account is waiting for the system administrator to verify your ownership details'
      : 'Your account is waiting for approval by your society administrator');
  }
  if (user.status === 'inactive') throw httpError(403, 'Your account has been deactivated');

  const [[me]] = await pool.query(SELECT_ME, [user.id]);
  res.json({ token: signToken(user), user: me });
}));

router.get('/me', requireAuth, wrap(async (req, res) => {
  const [[me]] = await pool.query(SELECT_ME, [req.user.id]);
  if (!me) throw httpError(404, 'User not found');
  res.json(me);
}));

router.put('/me', requireAuth, wrap(async (req, res) => {
  // Only members have a house; nobody can change their own role, status or society here
  const fields = req.user.role === 'resident' ? ['name', 'phone', 'block', 'house_no', 'family_members'] : ['name', 'phone'];
  const [set, values] = pickUpdate(req.body, fields);
  if (set) await pool.query(`UPDATE users SET ${set} WHERE id = ?`, [...values, req.user.id]);
  if (req.body.password) {
    checkPassword(req.body.password);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(req.body.password, 10), req.user.id]);
  }
  const [[me]] = await pool.query(SELECT_ME, [req.user.id]);
  res.json(me);
}));

// The browser sends its FCM device token here after the user allows notifications
router.put('/fcm-token', requireAuth, wrap(async (req, res) => {
  await pool.query('UPDATE users SET fcm_token = ? WHERE id = ?', [req.body.token || null, req.user.id]);
  res.json({ ok: true });
}));

export default router;
