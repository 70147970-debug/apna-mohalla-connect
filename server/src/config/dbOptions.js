// Connection settings shared by the app's pool and db/setup.js
const host = process.env.DB_HOST || 'localhost';
const isLocal = ['localhost', '127.0.0.1', '::1'].includes(host);

export const dbOptions = {
  host,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  // MySQL 8.4's default login (caching_sha2_password) needs TLS or the server's RSA key
  // the first time a user signs in. Fetching that key is safe when the DB is on this machine;
  // for a remote DB, set DB_SSL=true instead.
  allowPublicKeyRetrieval: isLocal,
  ...(process.env.DB_SSL === 'true' && { ssl: { rejectUnauthorized: true } }),
};
