// End-to-end API test: exercises every route as an admin and a fresh test resident,
// then deletes everything it created. The API must be running (npm run dev).
// Usage: npm test
// Settings (from server/.env or the shell):
//   API_URL                                  default http://localhost:<PORT or 5000>/api
//   TEST_ADMIN_EMAIL / TEST_ADMIN_PASSWORD   default ADMIN_EMAIL / ADMIN_PASSWORD
//   (set TEST_ADMIN_PASSWORD if you changed the admin password in the app)
// Note: the admin's registered device gets a few push notifications while this runs.
import 'dotenv/config';

const base = process.env.API_URL || `http://localhost:${process.env.PORT || 5000}/api`;
const adminEmail = process.env.TEST_ADMIN_EMAIL || process.env.ADMIN_EMAIL || 'admin@mohalla.local';
const adminPassword = process.env.TEST_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || 'Admin@123';

try {
  await fetch(`${base}/health`);
} catch {
  console.error(`✘ Cannot reach the API at ${base}. Start it first with: npm run dev`);
  process.exit(1);
}
let pass = 0, fail = 0;

async function call(method, path, token, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
}
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✔', name); }
  else { fail++; console.log('  ✘', name, extra); }
}
const show = (r) => JSON.stringify(r.data)?.slice(0, 200);

const stamp = Date.now();
const email = `test.resident.${stamp}@example.test`;
const residentPhone = `0300-${String(stamp).slice(-7)}`;

console.log('Auth');
let r = await call('POST', '/auth/login', null, { email: adminEmail, password: adminPassword, role: 'admin' });
check('admin login (with role=admin)', r.status === 200 && r.data.token, show(r));
if (!r.data?.token) { console.error('  Admin login failed: set TEST_ADMIN_PASSWORD to the current admin password.'); process.exit(1); }
const admin = r.data.token;
const societyId = r.data.user.society_id;
check('login returns the society', Number.isInteger(societyId) && Boolean(r.data.user.society_name), show(r));
r = await call('POST', '/auth/login', null, { email: adminEmail, password: adminPassword, role: 'resident' });
check('admin login as resident blocked → 403', r.status === 403, show(r));
r = await call('POST', '/auth/login', null, { email: adminEmail, password: adminPassword, role: 'manager' });
check('invalid role → 400', r.status === 400, show(r));
r = await call('POST', '/auth/login', null, { email: adminEmail, password: 'wrong-password', role: 'admin' });
check('wrong password → 401', r.status === 401);
r = await call('POST', '/auth/register', null, { role: 'admin', name: 'Sneaky', email: `x${stamp}@example.test`, password: 'secret123' });
check('public administrator sign-up refused → 403', r.status === 403, show(r));
r = await call('POST', '/auth/register', null, { role: 'member', name: 'Mismatch', email: `m${stamp}@example.test`, password: 'secret123', confirm_password: 'other123', house_no: '1', society_id: societyId });
check('member sign-up with mismatched passwords → 400', r.status === 400, show(r));
r = await call('POST', '/auth/register', null, { role: 'member', name: 'Test Resident', email, password: 'secret123', confirm_password: 'secret123', house_no: '12', block: 'B', phone: residentPhone, family_members: 4, society_id: societyId });
check('register member → 201', r.status === 201, show(r));
r = await call('POST', '/auth/register', null, { name: 'Dup', email: email.toUpperCase(), password: 'secret123', house_no: '1', society_id: societyId });
check('duplicate email (any case) → 409', r.status === 409, show(r));
r = await call('POST', '/auth/register', null, { name: 'X', email: 'x@example.test' });
check('missing fields → 400', r.status === 400, show(r));
r = await call('POST', '/auth/login', null, { email, password: 'secret123' });
check('pending resident blocked → 403', r.status === 403, show(r));

console.log('Residents (admin)');
r = await call('GET', '/residents?status=pending&q=Test', admin);
const resident = r.data?.find?.((x) => x.email === email);
check('list pending residents with search', r.status === 200 && resident, show(r));
r = await call('PATCH', `/residents/${resident.id}/status`, admin, { status: 'active' });
check('approve resident', r.status === 200, show(r));
r = await call('PUT', `/residents/${resident.id}`, admin, { block: 'C' });
check('edit resident record', r.status === 200 && r.data.block === 'C', show(r));
r = await call('PATCH', `/residents/${resident.id}/status`, admin, { status: 'bogus' });
check('invalid status → 400', r.status === 400);

r = await call('POST', '/auth/login', null, { email: email.toUpperCase(), password: 'secret123', role: 'admin' });
check('resident login as admin blocked → 403', r.status === 403, show(r));
r = await call('POST', '/auth/login', null, { email: email.toUpperCase(), password: 'secret123', role: 'resident' });
check('approved resident login (case-insensitive email, role=resident)', r.status === 200 && r.data.token && !r.data.user.password_hash, show(r));
const res = r.data.token;
r = await call('POST', '/auth/login', null, { email: residentPhone.replace('-', ' '), password: 'secret123', role: 'member' });
check('member login with phone number', r.status === 200 && r.data.user.email === email, show(r));
r = await call('POST', '/auth/login', null, { email, password: 'secret123', role: 'owner' });
check('member login as owner blocked → 403', r.status === 403 && /Society Member/.test(r.data.message), show(r));
r = await call('GET', '/residents', res);
check('resident cannot list residents → 403', r.status === 403);
r = await call('GET', '/auth/me', res);
check('GET /auth/me', r.status === 200 && r.data.email === email, show(r));
r = await call('PUT', '/auth/me', res, { phone: '0300-2222222', password: 'newpass123' });
check('update own profile + password', r.status === 200 && r.data.phone === '0300-2222222', show(r));
r = await call('POST', '/auth/login', null, { email, password: 'newpass123' });
check('login with new password', r.status === 200);
r = await call('PUT', '/auth/fcm-token', res, { token: 'fake-device-token' });
check('save FCM token', r.status === 200);

console.log('Complaints');
r = await call('POST', '/complaints', res, { title: 'Street light broken', description: 'Near gate 2', category: 'electrical', priority: 'high' });
check('resident files complaint', r.status === 201 && r.data.resident_name === 'Test Resident', show(r));
const complaintId = r.data.id;
r = await call('POST', '/complaints', res, { title: 'Withdraw me', description: 'x' });
const c2 = r.data.id;
r = await call('GET', '/complaints', res);
check('resident sees own complaints', r.status === 200 && r.data.length === 2 && r.data.every((c) => c.user_id === resident.id), show(r));
r = await call('PATCH', `/complaints/${complaintId}`, res, { status: 'resolved' });
check('resident cannot change status → 403', r.status === 403);
r = await call('PATCH', `/complaints/${complaintId}`, admin, { status: 'in_progress', admin_remarks: 'Electrician called' });
check('admin updates complaint', r.status === 200 && r.data.status === 'in_progress', show(r));
r = await call('GET', '/complaints?status=in_progress', admin);
check('admin filter by status', r.status === 200 && r.data.some((c) => c.id === complaintId) && r.data.every((c) => c.status === 'in_progress'));
r = await call('DELETE', `/complaints/${complaintId}`, res);
check('resident cannot withdraw non-open complaint → 403', r.status === 403);
r = await call('DELETE', `/complaints/${c2}`, res);
check('resident withdraws open complaint', r.status === 200);

console.log('Maintenance');
r = await call('POST', '/maintenance', res, { title: 'Tap leaking', description: 'Kitchen', type: 'plumbing', preferred_date: '2027-01-05' });
check('resident requests maintenance', r.status === 201 && r.data.preferred_date === '2027-01-05', show(r));
const mId = r.data.id;
r = await call('PATCH', `/maintenance/${mId}`, admin, { status: 'scheduled', scheduled_date: '2027-01-06', assigned_to: 'Aslam' });
check('admin schedules request', r.status === 200 && r.data.scheduled_date === '2027-01-06' && r.data.assigned_to === 'Aslam', show(r));
r = await call('PATCH', `/maintenance/${mId}`, admin, { scheduled_date: '' });
check('clearing a date stores NULL', r.status === 200 && r.data.scheduled_date === null, show(r));
r = await call('DELETE', `/maintenance/${mId}`, res);
check('resident cannot cancel scheduled request → 403', r.status === 403);

console.log('Announcements');
r = await call('POST', '/announcements', res, { title: 'x', body: 'y' });
check('resident cannot post → 403', r.status === 403);
r = await call('POST', '/announcements', admin, { title: 'Water off Sunday', body: 'Tank cleaning 10am-2pm', is_pinned: true });
check('admin posts pinned announcement', r.status === 201 && r.data.is_pinned === 1, show(r));
const aId = r.data.id;
r = await call('POST', '/announcements', admin, { title: 'Old notice', body: 'expired', expires_at: '2020-01-01' });
const expiredId = r.data.id;
r = await call('GET', '/announcements', res);
check('resident sees pinned first, no expired', r.status === 200 && r.data[0].id === aId && !r.data.some((a) => a.id === expiredId), show(r));
r = await call('GET', '/announcements', admin);
check('admin sees expired too', r.data.some((a) => a.id === expiredId));
r = await call('PUT', `/announcements/${aId}`, admin, { is_pinned: false });
check('admin unpins', r.status === 200 && r.data.is_pinned === 0, show(r));

console.log('Services');
r = await call('GET', '/services', res);
check('list services (seeded)', r.status === 200 && r.data.length >= 4, show(r));
r = await call('POST', '/services', admin, { name: 'Test AC Repair', category: 'Home Repair', phone: '0300-9' });
check('admin adds service', r.status === 201, show(r));
const sId = r.data.id;
r = await call('POST', `/services/${sId}/book`, res, { requested_date: '2027-01-10', notes: 'Split AC' });
check('resident books service', r.status === 201 && r.data.service_name === 'Test AC Repair', show(r));
const bId = r.data.id;
r = await call('PATCH', `/services/bookings/${bId}`, res, { status: 'confirmed' });
check('resident cannot confirm booking → 403', r.status === 403);
r = await call('PATCH', `/services/bookings/${bId}`, admin, { status: 'confirmed' });
check('admin confirms booking', r.status === 200 && r.data.status === 'confirmed', show(r));
r = await call('GET', '/services/bookings', res);
check('resident sees own bookings', r.status === 200 && r.data.length === 1);
r = await call('PUT', `/services/${sId}`, admin, { is_active: false });
check('admin hides service', r.status === 200 && r.data.is_active === 0, show(r));
r = await call('GET', '/services', res);
check('hidden service not shown to residents', !r.data.some((s) => s.id === sId));
r = await call('POST', `/services/${sId}/book`, res, { requested_date: '2027-01-11' });
check('cannot book hidden service → 404', r.status === 404);

console.log('Dashboard & notifications');
r = await call('GET', '/dashboard/stats', admin);
check('admin stats', r.status === 200 && typeof r.data.complaints.in_progress === 'number' && r.data.residents.active >= 1 && Array.isArray(r.data.categoryBreakdown) && Array.isArray(r.data.pendingResidents), show(r));
r = await call('GET', '/dashboard/stats', res);
check('resident stats (own only, no residents block)', r.status === 200 && r.data.complaints.in_progress === 1 && !r.data.residents && Array.isArray(r.data.recentBookings), show(r));
r = await call('GET', '/notifications', res);
const titles = r.data?.map?.((n) => n.title) || [];
check('resident got notifications (approval, complaint, maintenance, announcement, booking)',
  ['Account approved', 'Complaint updated', 'Maintenance request updated', '📢 Water off Sunday', 'Service booking updated'].every((t) => titles.includes(t)), JSON.stringify(titles));
r = await call('PATCH', '/notifications/read-all', res);
r = await call('GET', '/notifications', res);
check('mark all read', r.data.every((n) => n.is_read === 1));
r = await call('GET', '/notifications', admin);
check('admin notified of registration/complaint/booking', ['New resident registration', 'New complaint', 'New maintenance request', 'New service booking'].every((t) => r.data.some((n) => n.title === t)));

console.log('Owners, administrators & separate societies');
const ownerEmail = `test.owner.${stamp}@example.test`;
const ownerPhone = `0311-${String(stamp).slice(-7)}`;
const ownerBody = { role: 'owner', name: 'Test Owner', email: ownerEmail, phone: ownerPhone, password: 'owner123', confirm_password: 'owner123',
  society_name: `Test Society ${stamp}`, society_address: 'Street 1, Lahore', registry_no: `REG-${stamp}`, owner_cnic: '12345-1234567-1' };
r = await call('POST', '/auth/register', null, { ...ownerBody, owner_cnic: '123' });
check('owner sign-up with bad CNIC → 400', r.status === 400, show(r));
r = await call('POST', '/auth/register', null, ownerBody);
check('owner sign-up → 201', r.status === 201, show(r));
r = await call('POST', '/auth/login', null, { email: ownerEmail, password: 'owner123', role: 'owner' });
check('pending owner blocked → 403', r.status === 403 && /verify/.test(r.data.message), show(r));
r = await call('GET', '/owners?status=pending', res);
check('member cannot see owner requests → 403', r.status === 403);
r = await call('GET', '/owners?status=pending', admin);
const ownerRow = r.data?.find?.((o) => o.email === ownerEmail);
check('system administrator sees the pending owner + verification details', r.status === 200 && ownerRow?.registry_no === ownerBody.registry_no, show(r));
const societyB = ownerRow?.society_id;
r = await call('POST', '/auth/register', null, { role: 'member', name: 'Early', email: `early${stamp}@example.test`, password: 'secret123', house_no: '1', society_id: societyB });
check('cannot join an unverified society → 400', r.status === 400, show(r));
r = await call('POST', `/owners/${ownerRow?.id}/approve`, admin);
check('system administrator approves owner', r.status === 200 && r.data.status === 'active' && r.data.society_status === 'active', show(r));
r = await call('GET', '/societies');
check('approved society is listed for member sign-up', r.data.some((x) => x.id === societyB));
r = await call('POST', '/auth/login', null, { email: ownerEmail, password: 'owner123', role: 'admin' });
check('owner login as administrator blocked → 403', r.status === 403, show(r));
r = await call('POST', '/auth/login', null, { email: ownerPhone, password: 'owner123', role: 'owner' });
check('owner login (phone, role=owner)', r.status === 200 && r.data.user.role === 'owner', show(r));
const owner = r.data.token;
r = await call('PUT', '/societies/mine', owner, { name: `Test Society ${stamp} (renamed)` });
check('owner edits society profile', r.status === 200 && /renamed/.test(r.data.name), show(r));
r = await call('PUT', '/societies/mine', admin, { name: 'Hacked' });
check('administrator cannot edit society profile → 403', r.status === 403);
r = await call('POST', '/admins', admin, { name: 'X', email: `y${stamp}@example.test`, password: 'secret123' });
check('administrator cannot create administrators → 403', r.status === 403);
const adminBEmail = `test.admin.${stamp}@example.test`;
r = await call('POST', '/admins', owner, { name: 'Society B Admin', email: adminBEmail, password: 'adminb123' });
check('owner creates an administrator', r.status === 201 && r.data.status === 'active', show(r));
const adminBId = r.data.id;
r = await call('POST', '/auth/login', null, { email: adminBEmail, password: 'adminb123', role: 'member' });
check('administrator login as member blocked → 403', r.status === 403);
r = await call('POST', '/auth/login', null, { email: adminBEmail, password: 'adminb123', role: 'admin' });
check('new administrator login (role=admin)', r.status === 200 && r.data.user.society_id === societyB, show(r));
const adminB = r.data.token;
r = await call('GET', '/complaints', adminB);
check("society B administrator can't see society A complaints", r.status === 200 && !r.data.some((c) => c.id === complaintId));
r = await call('PATCH', `/complaints/${complaintId}`, adminB, { status: 'closed' });
check("society B administrator can't update society A complaint → 404", r.status === 404);
r = await call('GET', '/residents', adminB);
check("society B administrator can't see society A members", r.status === 200 && !r.data.some((x) => x.email === email));
r = await call('GET', '/services', adminB);
check('society B has its own (empty) service directory', r.status === 200 && r.data.length === 0);
r = await call('GET', '/complaints', owner);
check('owner can view complaints (read-only)', r.status === 200);
r = await call('GET', '/residents', owner);
check('owner can view members', r.status === 200);
r = await call('POST', '/complaints', owner, { title: 'x', description: 'y' });
check('owner cannot file complaints → 403', r.status === 403);
r = await call('PATCH', `/residents/${resident.id}/status`, owner, { status: 'inactive' });
check('owner cannot approve/deactivate members → 403', r.status === 403);
r = await call('POST', '/announcements', owner, { title: 'x', body: 'y' });
check('owner cannot post announcements → 403', r.status === 403);
r = await call('GET', '/dashboard/stats', owner);
check('owner dashboard shows administrator count', r.status === 200 && r.data.admins.active === 1 && r.data.residents, show(r));
r = await call('POST', `/admins/${adminBId}/reset-password`, owner);
const adminTemp = r.data?.temporaryPassword;
r = await call('POST', '/auth/login', null, { email: adminBEmail, password: adminTemp, role: 'admin' });
check('owner resets an administrator password (temporary password works)', r.status === 200, show(r));
r = await call('PATCH', `/admins/${adminBId}/status`, owner, { status: 'inactive' });
check('owner deactivates administrator', r.status === 200);
r = await call('GET', '/auth/me', adminB);
check("deactivated administrator's existing session stops working → 401", r.status === 401);
r = await call('POST', `/residents/${resident.id}/reset-password`, admin);
const memberTemp = r.data?.temporaryPassword;
r = await call('POST', '/auth/login', null, { email, password: memberTemp, role: 'member' });
check('administrator resets a member password (temporary password works)', r.status === 200, show(r));

console.log('Cleanup');
// Remove the test society B and its people straight from the database
const { default: pool } = await import('../src/config/db.js');
await pool.query('DELETE FROM users WHERE email IN (?, ?)', [ownerEmail, adminBEmail]);
if (societyB) await pool.query('DELETE FROM societies WHERE id = ?', [societyB]);
await pool.end();
await call('DELETE', `/announcements/${aId}`, admin);
await call('DELETE', `/announcements/${expiredId}`, admin);
await call('DELETE', `/services/${sId}`, admin);
r = await call('DELETE', `/residents/${resident.id}`, admin);
check('delete resident (cascades their data)', r.status === 200);
r = await call('GET', '/complaints', admin);
check('their complaints are gone', !r.data.some((c) => c.user_id === resident.id));
// admin's own notifications from this run
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
