import { useState } from 'react';
import api, { errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { Alert, Badge, Empty, PageHeader, formData, formatDate, useList } from '../components/ui';

export default function Residents() {
  const { isAdmin } = useAuth();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const params = new URLSearchParams({ ...(status && { status }), ...(q && { q }) }).toString();
  const list = useList(`/residents${params ? `?${params}` : ''}`);

  async function setResidentStatus(r, newStatus) {
    try {
      await api.patch(`/residents/${r.id}/status`, { status: newStatus });
      list.replace({ ...r, status: newStatus });
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  async function save(e) {
    e.preventDefault();
    try {
      const { data } = await api.put(`/residents/${editing}`, formData(e));
      list.replace(data);
      setEditing(null);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  // Member forgot their password: give them a temporary one to change from My Profile
  async function resetPassword(r) {
    if (!confirm(`Give ${r.name} a new temporary password?`)) return;
    try {
      const { data } = await api.post(`/residents/${r.id}/reset-password`);
      prompt(`Temporary password for ${r.name}. Share it with them privately; they should change it from My Profile.`, data.temporaryPassword);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  async function remove(r) {
    if (!confirm(`Permanently delete ${r.name} and all their complaints and requests?`)) return;
    await api.delete(`/residents/${r.id}`);
    list.remove(r.id);
  }

  return (
    <>
      <PageHeader
        title="Resident Records"
        subtitle={isAdmin ? 'Approve registrations and keep resident details up to date' : 'Members of your society (view only)'}
      />

      <div className="filters">
        <input className="search" placeholder="Search name, email, house, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
        {['', 'pending', 'active', 'inactive'].map((s) => (
          <button key={s} className={`chip ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>
            {s || 'All'}
          </button>
        ))}
      </div>

      <Alert>{list.error}</Alert>
      {list.loading ? <p className="muted">Loading…</p> : list.items.length === 0 ? (
        <Empty>No residents found.</Empty>
      ) : (
        <div className="card table-wrap">
          <table className="responsive">
            <thead>
              <tr><th>Name</th><th>House</th><th>Contact</th><th>Family</th><th>Joined</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {list.items.map((r) => editing === r.id ? (
                <tr key={r.id}>
                  <td colSpan={7}>
                    <form className="admin-row" onSubmit={save}>
                      <input name="name" defaultValue={r.name} placeholder="Name" required />
                      <input name="block" defaultValue={r.block || ''} placeholder="Block" />
                      <input name="house_no" defaultValue={r.house_no || ''} placeholder="House no." required />
                      <input name="phone" defaultValue={r.phone || ''} placeholder="Phone" />
                      <input name="family_members" type="number" min="1" defaultValue={r.family_members} />
                      <button className="btn btn-primary">Save</button>
                      <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
                    </form>
                  </td>
                </tr>
              ) : (
                <tr key={r.id}>
                  <td data-label="Name"><strong>{r.name}</strong></td>
                  <td data-label="House">{r.block ? `${r.block}-` : ''}{r.house_no}</td>
                  <td data-label="Contact"><span><div>{r.email}</div><small className="muted">{r.phone}</small></span></td>
                  <td data-label="Family">{r.family_members}</td>
                  <td data-label="Joined">{formatDate(r.created_at)}</td>
                  <td data-label="Status"><Badge value={r.status} /></td>
                  <td className="actions">
                    {isAdmin && <>
                    {r.status !== 'active' && <button className="btn btn-primary small" onClick={() => setResidentStatus(r, 'active')}>{r.status === 'pending' ? 'Approve' : 'Activate'}</button>}
                    {r.status === 'active' && <button className="btn btn-ghost small" onClick={() => setResidentStatus(r, 'inactive')}>Deactivate</button>}
                    <button className="btn btn-ghost small" onClick={() => setEditing(r.id)}>Edit</button>
                    <button className="btn btn-ghost small" onClick={() => resetPassword(r)}>Reset password</button>
                    <button className="btn btn-ghost small danger" onClick={() => remove(r)}>Delete</button>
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
