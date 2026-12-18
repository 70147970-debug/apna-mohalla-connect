// Fills the database with realistic demo data (residents, complaints, maintenance,
// announcements, bookings) so screens look populated for demos and UI design.
// Usage:  npm run seed:demo            -> add demo data (skips if already added)
//         npm run seed:demo -- --remove -> delete all demo data again
// Demo residents use @demo.local emails and a random password, so nobody can log in as them.
import 'dotenv/config';
import crypto from 'node:crypto';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { dbOptions } from '../src/config/dbOptions.js';

const conn = await mysql.createConnection({ ...dbOptions, database: process.env.DB_NAME || 'apna_mohalla' });

const residents = [
  ['Ayesha Khan', 'ayesha@demo.local', '0300-1234567', 'A', '12', 5],
  ['Bilal Ahmed', 'bilal@demo.local', '0321-7654321', 'B', '7', 4],
  ['Fatima Raza', 'fatima@demo.local', '0333-1112233', 'C', '24', 3],
  ['Usman Tariq', 'usman@demo.local', '0345-9988776', 'A', '3', 6],
  ['Sana Malik', 'sana@demo.local', '0312-4455667', 'D', '18', 2],
];
const announcementTitles = [
  'Water supply off on Sunday',
  'Monthly society meeting',
  'New security guards at Gate 2',
];

if (process.argv.includes('--remove')) {
  const [r] = await conn.query(`DELETE FROM users WHERE email LIKE '%@demo.local'`);
  const [a] = await conn.query('DELETE FROM announcements WHERE title IN (?)', [announcementTitles]);
  console.log(`✔ Removed ${r.affectedRows} demo residents (and their records) and ${a.affectedRows} demo announcements`);
  await conn.end();
  process.exit(0);
}

const [already] = await conn.query(`SELECT id FROM users WHERE email LIKE '%@demo.local' LIMIT 1`);
if (already.length) {
  console.log('Demo data already present. Run with --remove first to recreate it.');
  await conn.end();
  process.exit(0);
}

const [[society]] = await conn.query('SELECT id FROM societies ORDER BY id LIMIT 1');
if (!society) {
  console.log('No society found. Run npm run db:setup (or npm run db:migrate) first.');
  await conn.end();
  process.exit(1);
}
const hash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
const ids = [];
for (const [i, [name, email, phone, block, house, family]] of residents.entries()) {
  const status = i === residents.length - 1 ? 'pending' : 'active'; // one awaiting approval
  const [r] = await conn.query(
    `INSERT INTO users (name, email, phone, password_hash, role, society_id, block, house_no, family_members, status, created_at)
     VALUES (?, ?, ?, ?, 'resident', ?, ?, ?, ?, ?, NOW() - INTERVAL ? DAY)`,
    [name, email, phone, hash, society.id, block, house, family, status, 40 - i * 7]
  );
  ids.push(r.insertId);
}
const [ayesha, bilal, fatima, usman] = ids;

const complaints = [
  [ayesha, 'Street light not working', 'The street light outside House A-12 has been off for a week. The lane is very dark at night.', 'electrical', 'high', 'open', null, 1],
  [bilal, 'Garbage not collected', 'Garbage has not been picked up from Block B for three days.', 'cleanliness', 'medium', 'in_progress', 'Contractor informed, pickup scheduled for tomorrow.', 3],
  [fatima, 'Loud music late at night', 'Loud music from a nearby house after midnight on weekends.', 'noise', 'low', 'resolved', 'Spoke with the resident, issue resolved.', 9],
  [usman, 'Car parked blocking gate', 'An unknown car is regularly parked in front of my gate.', 'parking', 'medium', 'open', null, 2],
  [ayesha, 'Water leakage in main line', 'Water is leaking from the main pipeline near the park.', 'plumbing', 'high', 'in_progress', 'Plumber assigned.', 5],
];
for (const [uid, title, desc, cat, pri, status, remarks, daysAgo] of complaints) {
  await conn.query(
    `INSERT INTO complaints (user_id, title, description, category, priority, status, admin_remarks, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NOW() - INTERVAL ? DAY)`,
    [uid, title, desc, cat, pri, status, remarks, daysAgo]
  );
}

const maintenance = [
  [bilal, 'Kitchen tap replacement', 'Kitchen tap is broken and needs replacing.', 'plumbing', 2, null, null, 'pending', 1],
  [ayesha, 'Ceiling fan repair', 'Bedroom fan makes noise and runs slowly.', 'electrical', 1, 3, 'Rashid Electrician', 'scheduled', 2],
  [fatima, 'Paint boundary wall', 'Boundary wall paint is peeling off.', 'painting', 7, 6, 'Society Maintenance Team', 'in_progress', 6],
  [usman, 'Door lock fixing', 'Main door lock is jammed.', 'carpentry', -4, -5, 'Akram Carpenter', 'completed', 10],
];
for (const [uid, title, desc, type, pref, sched, assigned, status, daysAgo] of maintenance) {
  await conn.query(
    `INSERT INTO maintenance_requests (user_id, title, description, type, preferred_date, scheduled_date, assigned_to, status, created_at)
     VALUES (?, ?, ?, ?, CURDATE() + INTERVAL ? DAY, IF(? IS NULL, NULL, CURDATE() + INTERVAL ? DAY), ?, ?, NOW() - INTERVAL ? DAY)`,
    [uid, title, desc, type, pref, sched, sched, assigned, status, daysAgo]
  );
}

const [[admin]] = await conn.query(`SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1`);
const announcements = [
  [announcementTitles[0], 'Water supply will be off from 10 AM to 2 PM on Sunday for tank cleaning. Please store water in advance.', true, 1],
  [announcementTitles[1], 'The monthly society meeting will be held on Saturday at 5 PM in the community hall. All residents are requested to attend.', false, 3],
  [announcementTitles[2], 'Two new security guards have joined at Gate 2. Please show your resident card when entering after 11 PM.', false, 6],
];
for (const [title, body, pinned, daysAgo] of announcements) {
  await conn.query(
    'INSERT INTO announcements (title, body, is_pinned, created_by, society_id, created_at) VALUES (?, ?, ?, ?, ?, NOW() - INTERVAL ? DAY)',
    [title, body, pinned, admin?.id ?? null, society.id, daysAgo]
  );
}

const [services] = await conn.query('SELECT id FROM services WHERE society_id = ? ORDER BY id LIMIT 3', [society.id]);
const bookings = [
  [services[0], ayesha, 2, 'Please come in the morning.', 'requested'],
  [services[1], bilal, 1, null, 'confirmed'],
  [services[2], fatima, -3, 'Thank you!', 'completed'],
];
for (const [svc, uid, inDays, notes, status] of bookings) {
  if (!svc) continue;
  await conn.query(
    'INSERT INTO service_bookings (service_id, user_id, requested_date, notes, status) VALUES (?, ?, CURDATE() + INTERVAL ? DAY, ?, ?)',
    [svc.id, uid, inDays, notes, status]
  );
}

console.log(`✔ Demo data added: ${ids.length} residents, ${complaints.length} complaints, ${maintenance.length} maintenance requests, ${announcements.length} announcements, ${bookings.length} bookings`);
console.log('  Remove it any time with: npm run seed:demo -- --remove');
await conn.end();
