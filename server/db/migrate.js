// Brings an existing database up to the multi-society / multi-role schema.
// Safe to run any number of times: each step checks first.
// Usage: npm run db:migrate   (db:setup also runs it)
import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { dbOptions } from '../src/config/dbOptions.js';

const dbName = process.env.DB_NAME || 'apna_mohalla';

async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [dbName, table, column]
  );
  return rows.length > 0;
}

async function addSocietyColumn(conn, table, onDelete, after) {
  if (await columnExists(conn, table, 'society_id')) return false;
  await conn.query(`ALTER TABLE ${table} ADD COLUMN society_id INT NULL AFTER ${after},
    ADD FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE ${onDelete}`);
  return true;
}

/** Runs every migration step on an open connection to the app database. */
export async function migrate(conn, log = console.log) {
  await conn.query(`CREATE TABLE IF NOT EXISTS societies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    address VARCHAR(255),
    registry_no VARCHAR(100),
    owner_cnic VARCHAR(20),
    status ENUM('pending','active','rejected') NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);

  // Role "owner" (Society Owner) next to admin / resident
  const [[roleCol]] = await conn.query(
    `SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'`, [dbName]);
  if (!roleCol.type.includes("'owner'")) {
    await conn.query(`ALTER TABLE users MODIFY role ENUM('admin','resident','owner') NOT NULL DEFAULT 'resident'`);
    log('✔ users.role now allows "owner"');
  }

  if (await addSocietyColumn(conn, 'users', 'SET NULL', 'role')) log('✔ users.society_id added');
  if (!(await columnExists(conn, 'users', 'is_superadmin'))) {
    await conn.query('ALTER TABLE users ADD COLUMN is_superadmin BOOLEAN NOT NULL DEFAULT FALSE AFTER society_id');
    log('✔ users.is_superadmin added');
  }
  if (await addSocietyColumn(conn, 'announcements', 'CASCADE', 'is_pinned')) log('✔ announcements.society_id added');
  if (await addSocietyColumn(conn, 'services', 'CASCADE', 'is_active')) log('✔ services.society_id added');

  // Everything created before multi-society support belongs to one default society
  let [[first]] = await conn.query('SELECT id FROM societies ORDER BY id LIMIT 1');
  if (!first) {
    const name = process.env.SOCIETY_NAME || 'Apna Mohalla Society';
    const [r] = await conn.query(`INSERT INTO societies (name, address, status) VALUES (?, ?, 'active')`,
      [name, process.env.SOCIETY_ADDRESS || null]);
    first = { id: r.insertId };
    log(`✔ Default society created: ${name}`);
  }
  const [u] = await conn.query(
    `UPDATE users SET society_id = ? WHERE society_id IS NULL AND role IN ('admin','resident')`, [first.id]);
  const [a] = await conn.query('UPDATE announcements SET society_id = ? WHERE society_id IS NULL', [first.id]);
  const [s] = await conn.query('UPDATE services SET society_id = ? WHERE society_id IS NULL', [first.id]);
  if (u.affectedRows + a.affectedRows + s.affectedRows) {
    log(`✔ Linked ${u.affectedRows} users, ${a.affectedRows} announcements, ${s.affectedRows} services to society #${first.id}`);
  }

  // The system administrator verifies new owners: the configured admin, else the oldest admin
  const [[sa]] = await conn.query('SELECT id FROM users WHERE is_superadmin = TRUE LIMIT 1');
  if (!sa) {
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@mohalla.local').toLowerCase();
    const [[pick]] = await conn.query(
      `SELECT id, email FROM users WHERE role = 'admin' ORDER BY (email = ?) DESC, id LIMIT 1`, [adminEmail]);
    if (pick) {
      await conn.query('UPDATE users SET is_superadmin = TRUE WHERE id = ?', [pick.id]);
      log(`✔ ${pick.email} is now the system administrator`);
    }
  }
  return first.id;
}

// Run directly: npm run db:migrate
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const conn = await mysql.createConnection({ ...dbOptions, database: dbName });
  await migrate(conn);
  await conn.end();
  console.log('Migration done.');
}
