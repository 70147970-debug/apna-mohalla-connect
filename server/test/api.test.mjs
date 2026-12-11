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

const email = `test.resident.${Date.now()}@example.test`;

console.log('Auth');
let r = await call('POST', '/auth/login', null, { email: adminEmail, password: adminPassword });
check('admin login', r.status === 200 && r.data.token, show(r));
if (!r.data?.token) { console.error('  Admin login failed: set TEST_ADMIN_PASSWORD to the current admin password.'); process.exit(1); }
const admin = r.data.token;
r = await call('POST', '/auth/login', null, { email: adminEmail, password: 'wrong-password' });
check('wrong password → 401', r.status === 401);
r = await call('POST', '/auth/register', null, { name: 'Test Resident', email, password: 'secret123', house_no: '12', block: 'B', phone: '0300-1111111', family_members: 4 });
check('register resident → 201', r.status === 201, show(r));
r = await call('POST', '/auth/register', null, { name: 'Dup', email: email.toUpperCase(), password: 'secret123', house_no: '1' });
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

r = await call('POST', '/auth/login', null, { email: email.toUpperCase(), password: 'secret123' });
check('approved resident login (case-insensitive email)', r.status === 200 && r.data.token && !r.data.user.password_hash, show(r));
const res = r.data.token;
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
check('admin stats', r.status === 200 && typeof r.data.complaints.in_progress === 'number' && r.data.residents.active >= 1, show(r));
r = await call('GET', '/dashboard/stats', res);
check('resident stats (own only, no residents block)', r.status === 200 && r.data.complaints.in_progress === 1 && !r.data.residents, show(r));
r = await call('GET', '/notifications', res);
const titles = r.data?.map?.((n) => n.title) || [];
check('resident got notifications (approval, complaint, maintenance, announcement, booking)',
  ['Account approved', 'Complaint updated', 'Maintenance request updated', '📢 Water off Sunday', 'Service booking updated'].every((t) => titles.includes(t)), JSON.stringify(titles));
r = await call('PATCH', '/notifications/read-all', res);
r = await call('GET', '/notifications', res);
check('mark all read', r.data.every((n) => n.is_read === 1));
r = await call('GET', '/notifications', admin);
check('admin notified of registration/complaint/booking', ['New resident registration', 'New complaint', 'New maintenance request', 'New service booking'].every((t) => r.data.some((n) => n.title === t)));

console.log('Cleanup');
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
