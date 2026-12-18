// Network defaults for outgoing requests (Firebase: oauth2/fcm.googleapis.com).
// Imported first in index.js.
//
// Some networks advertise IPv6 but can't actually reach the internet over it, and can be
// slow over IPv4. Node's defaults (try IPv6 first, give each address only 250 ms) then
// make every Firebase call fail with "Error while making request(s)". So:
//  - resolve IPv4 addresses first, and
//  - connect to one address at a time with the normal OS timeout instead of 250 ms.
import dns from 'node:dns';
import net from 'node:net';

dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamily(false);
