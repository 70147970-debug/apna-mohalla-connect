import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errorMessage } from '../api';
import { Alert, formData } from '../components/ui';
import { ROLES } from '../roles';
import { RoleHeader } from './Login';

// Sign-up for Society Members and Society Owners. Administrators can't sign up here.
export default function Register() {
  const { role: roleKey = 'member' } = useParams();
  const role = ROLES[roleKey] || ROLES.member;
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const [societies, setSocieties] = useState(null);

  useEffect(() => {
    if (role.key !== 'member') return;
    api.get('/societies').then(({ data }) => setSocieties(data)).catch(() => setSocieties([]));
  }, [role.key]);

  if (role.key === 'admin') {
    return (
      <div className="auth-page">
        <div className="auth-card fade-in">
          <RoleHeader role={role} title="No public sign-up" />
          <Alert tone="info">
            Administrator accounts can't be created here. Your society owner creates them from the
            Administrators page and gives you your sign-in details.
          </Alert>
          <Link to="/login/admin" className="btn btn-primary">Back to administrator sign in</Link>
        </div>
      </div>
    );
  }

  async function onSubmit(e) {
    e.preventDefault();
    const body = formData(e);
    if (body.password !== body.confirm_password) return setError('Passwords do not match');
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/auth/register', { ...body, role: role.key });
      setDone(data.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const isOwner = role.key === 'owner';

  return (
    <div className="auth-page">
      <div className="auth-card wide fade-in">
        <RoleHeader
          role={role}
          title={isOwner ? 'Register your society' : 'Join your Mohalla'}
          subtitle={isOwner
            ? 'The system administrator verifies your ownership details before your society goes live.'
            : 'Your society administrator approves new members.'}
        />
        {done ? (
          <>
            <Alert tone="ok">{done}</Alert>
            <Link to={`/login/${role.key}`} className="btn btn-primary">Back to sign in</Link>
          </>
        ) : (
          <>
            <Alert>{error}</Alert>
            {!isOwner && societies?.length === 0 && (
              <Alert tone="info">No society is open for sign-up yet. Ask your society owner to register it first.</Alert>
            )}
            <form onSubmit={onSubmit} className="form grid-2">
              <label className="span-2">Full name<input name="name" required autoComplete="name" /></label>
              <label>Email address<input name="email" type="email" required autoComplete="email" /></label>
              <label>Phone number<input name="phone" type="tel" required={isOwner} placeholder="03XX-XXXXXXX" autoComplete="tel" /></label>
              <label>Password<input name="password" type="password" minLength={6} required autoComplete="new-password" /></label>
              <label>Confirm password<input name="confirm_password" type="password" minLength={6} required autoComplete="new-password" /></label>

              {isOwner ? (
                <>
                  <h3 className="span-2 form-section">Society details</h3>
                  <label className="span-2">Society name<input name="society_name" required placeholder="e.g. Gulshan Block C Society" /></label>
                  <label className="span-2">Society address<input name="society_address" required placeholder="Street, area, city" /></label>
                  <h3 className="span-2 form-section">Ownership verification</h3>
                  <label>Property / society registration no.<input name="registry_no" required placeholder="As on your registry papers" /></label>
                  <label>Owner CNIC<input name="owner_cnic" required inputMode="numeric" pattern="\d{5}-?\d{7}-?\d" placeholder="35202-1234567-1" title="13 digits, e.g. 35202-1234567-1" /></label>
                  <p className="span-2 muted small">These details are only shown to the system administrator to verify that you own the society.</p>
                </>
              ) : (
                <>
                  <label className="span-2">Society
                    <select name="society_id" required defaultValue="">
                      <option value="" disabled>{societies ? 'Choose your society' : 'Loading…'}</option>
                      {societies?.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}{s.address ? ` — ${s.address}` : ''}</option>
                      ))}
                    </select>
                  </label>
                  <label>House / apartment no.<input name="house_no" required /></label>
                  <label>Block / street<input name="block" /></label>
                  <label>Family members<input name="family_members" type="number" min="1" max="30" defaultValue="1" /></label>
                </>
              )}
              <button className="btn btn-primary span-2" disabled={busy}>
                {busy ? <><span className="spinner" aria-hidden /> Submitting…</> : isOwner ? 'Submit for verification' : 'Create account'}
              </button>
            </form>
            <p className="muted small">Already registered? <Link to={`/login/${role.key}`}>Sign in</Link></p>
          </>
        )}
      </div>
    </div>
  );
}
