// Forward rejected promises from async route handlers to the Express error handler
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// Throws 400 if any of the named fields are missing or blank
export function requireFields(body, fields) {
  const missing = fields.filter((f) => body[f] === undefined || String(body[f]).trim() === '');
  if (missing.length) throw httpError(400, `Missing required field(s): ${missing.join(', ')}`);
}

// Keep only allowed keys; returns [setClause, values] for an UPDATE
export function pickUpdate(body, allowed) {
  const keys = allowed.filter((k) => body[k] !== undefined);
  return [keys.map((k) => `${k} = ?`).join(', '), keys.map((k) => (body[k] === '' ? null : body[k]))];
}
