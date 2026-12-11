// Creates the database + tables, then seeds an admin account and sample services.
// Usage: npm run db:setup
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { dbOptions } from '../src/config/dbOptions.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const dbName = process.env.DB_NAME || 'apna_mohalla';

const conn = await mysql.createConnection({ ...dbOptions, multipleStatements: true });

let sql = fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8');
sql = sql.replaceAll('apna_mohalla', dbName);
await conn.query(sql);
console.log(`✔ Schema created in database "${dbName}"`);

const adminEmail = process.env.ADMIN_EMAIL || 'admin@mohalla.local';
const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123';
const [existing] = await conn.query('SELECT id FROM users WHERE email = ?', [adminEmail]);
if (existing.length === 0) {
  const hash = await bcrypt.hash(adminPassword, 10);
  await conn.query(
    `INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'admin', 'active')`,
    ['Society Admin', adminEmail, hash]
  );
  console.log(`✔ Admin created: ${adminEmail} (password from ADMIN_PASSWORD in .env)`);
} else {
  console.log('• Admin already exists, skipped');
}

const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM services');
if (n === 0) {
  await conn.query(
    `INSERT INTO services (name, category, provider_name, phone, description, available_hours) VALUES ?`,
    [[
      ['Plumbing Service', 'Home Repair', 'Aslam Plumbers', '0300-0000001', 'Leaks, fittings, water tanks', '9am - 6pm'],
      ['Electrician', 'Home Repair', 'Bilal Electric Works', '0300-0000002', 'Wiring, UPS, fans, lights', '9am - 8pm'],
      ['Community Clinic', 'Health', 'Dr. Sana (GP)', '0300-0000003', 'General checkups for residents', '5pm - 9pm'],
      ['Waste Collection', 'Sanitation', 'Society Staff', '0300-0000004', 'Door-to-door garbage pickup', 'Daily 8am'],
    ]]
  );
  console.log('✔ Sample services added');
}

await conn.end();
console.log('Done.');
