import { useState } from 'react';
import api, { errorMessage } from '../api';
import { Alert, Badge, Empty, PageHeader, formData, formatDate, useList } from '../components/ui';

// Society Owner creates and manages the administrators of their society.
// This is the only way an administrator account comes into existence.
export default function Administrators() {
  const list = useList('/admins');
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function create(e) {
    e.preventDefault();
    const body = formData(e);
    if (body.password !== body.confirm_password) return setError('Passwords do not match');
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/admins', body);
      list.prepend(data);
      setShowForm(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(a, status) {
    if (status === 'inactive' && !confirm(`Deactivate ${a.name}? They will be signed out and can't sign in until you activate them again.`)) return;
    try {
      const { data } = await api.patch(`/admins/${a.id}/status`, { status });
      list.replace(data);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  async function resetPassword(a) {
    if (!confirm(`Give ${a.name} a new temporary password?`)) return;
    try {
      const { data } = await api.post(`/admins/${a.id}/reset-password`);
      prompt(`Temporary password for ${a.name}. Share it privately; they should change it from My Profile.`, data.temporaryPassword);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Administrators"
        subtitle="People who run your society day to day: approving members, complaints, announcements"
        action={<button className="btn btn-primary" onClick={() => setShowForm((s) => !s)}>{showForm ? 'Cancel' : '+ Add administrator'}</button>}
      />

      {showForm && (
        <form className="card form grid-2" onSubmit={create}>
          <Alert>{error}</Alert>
          <label>Full name<input name="name" required /></label>
          <label>Email address<input name="email" type="email" required /></label>
          <label>Phone number<input name="phone" type="tel" placeholder="03XX-XXXXXXX" /></label>
          <span />
          <label>Password<input name="password" type="password" minLength={6} required autoComplete="new-password" /></label>
          <label>Confirm password<input name="confirm_password" type="password" minLength={6} required autoComplete="new-password" /></label>
          <p className="span-2 muted small">Share the email and password with the new administrator. They sign in by choosing “Society Administrator”.</p>
          <button className="btn btn-primary span-2" disabled={busy}>{busy ? 'Creating…' : 'Create administrator'}</button>
        </form>
      )}

      <Alert>{list.error}</Alert>
      {list.loading ? <p className="muted">Loading…</p> : list.items.length === 0 ? (
        <Empty>No administrators yet. Add one so members can be approved and complaints handled.</Empty>
      ) : (
        <div className="card table-wrap">
          <table className="responsive">
            <thead><tr><th>Name</th><th>Contact</th><th>Added</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.items.map((a) => (
                <tr key={a.id}>
                  <td data-label="Name"><strong>{a.name}</strong>{a.is_superadmin ? <small className="muted"> · system administrator</small> : null}</td>
                  <td data-label="Contact"><span><div>{a.email}</div><small className="muted">{a.phone}</small></span></td>
                  <td data-label="Added">{formatDate(a.created_at)}</td>
                  <td data-label="Status"><Badge value={a.status} /></td>
                  <td className="actions">
                    {!a.is_superadmin && <>
                      {a.status === 'active'
                        ? <button className="btn btn-ghost small" onClick={() => setStatus(a, 'inactive')}>Deactivate</button>
                        : <button className="btn btn-primary small" onClick={() => setStatus(a, 'active')}>Activate</button>}
                      <button className="btn btn-ghost small" onClick={() => resetPassword(a)}>Reset password</button>
                    </>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
