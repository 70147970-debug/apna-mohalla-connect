import { useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../api';
import { Alert, formData } from '../components/ui';

export default function Register() {
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    const body = formData(e);
    if (body.password !== body.confirm) return setError('Passwords do not match');
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/auth/register', body);
      setDone(data.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card wide">
        <h1>Join your Mohalla</h1>
        <p className="muted">Register as a resident. The society admin will approve your account.</p>
        {done ? (
          <>
            <Alert tone="ok">{done}</Alert>
            <Link to="/login" className="btn btn-primary">Back to sign in</Link>
          </>
        ) : (
          <>
            <Alert>{error}</Alert>
            <form onSubmit={onSubmit} className="form grid-2">
              <label className="span-2">Full name<input name="name" required /></label>
              <label>Email<input name="email" type="email" required /></label>
              <label>Phone<input name="phone" type="tel" placeholder="03XX-XXXXXXX" /></label>
              <label>Block / Street<input name="block" /></label>
              <label>House no.<input name="house_no" required /></label>
              <label>Family members<input name="family_members" type="number" min="1" max="30" defaultValue="1" /></label>
              <span />
              <label>Password<input name="password" type="password" minLength={6} required /></label>
              <label>Confirm password<input name="confirm" type="password" minLength={6} required /></label>
              <button className="btn btn-primary span-2" disabled={busy}>{busy ? 'Submitting…' : 'Register'}</button>
            </form>
            <p className="muted small">Already registered? <Link to="/login">Sign in</Link></p>
          </>
        )}
      </div>
    </div>
  );
}
