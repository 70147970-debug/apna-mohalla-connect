import { useState } from 'react';
import api, { errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { Alert, Badge, Empty, PageHeader, formData, formatDate, titleCase, useList } from '../components/ui';

const TYPES = ['plumbing', 'electrical', 'carpentry', 'painting', 'cleaning', 'appliance', 'other'];
const STATUSES = ['pending', 'scheduled', 'in_progress', 'completed', 'rejected'];

export default function Maintenance() {
  const { isAdmin, isMember, isStaff } = useAuth();
  const [filter, setFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const list = useList(`/maintenance${filter ? `?status=${filter}` : ''}`);
  const today = new Date().toISOString().slice(0, 10);

  async function create(e) {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      const { data } = await api.post('/maintenance', formData(e));
      list.prepend(data);
      form.reset();
      setShowForm(false);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function update(id, e) {
    e.preventDefault();
    try {
      const { data } = await api.patch(`/maintenance/${id}`, formData(e));
      list.replace(data);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  async function cancel(id) {
    if (!confirm(isAdmin ? 'Delete this request?' : 'Cancel this request?')) return;
    try {
      await api.delete(`/maintenance/${id}`);
      list.remove(id);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Maintenance Requests"
        subtitle={isAdmin ? 'Schedule and assign maintenance work' : isStaff ? 'Maintenance work across your society (view only)' : 'Request repairs and upkeep for your home'}
        action={isMember && (
          <button className="btn btn-primary" onClick={() => setShowForm((s) => !s)}>
            {showForm ? 'Cancel' : '+ New request'}
          </button>
        )}
      />

      {showForm && (
        <form className="card form grid-2" onSubmit={create}>
          <Alert>{error}</Alert>
          <label className="span-2">Title<input name="title" required maxLength={150} placeholder="e.g. Kitchen tap leaking" /></label>
          <label>Type
            <select name="type">{TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}</select>
          </label>
          <label>Preferred date<input name="preferred_date" type="date" min={today} /></label>
          <label className="span-2">Details<textarea name="description" required rows={4} /></label>
          <button className="btn btn-primary span-2">Submit request</button>
        </form>
      )}

      <div className="filters">
        {['', ...STATUSES].map((s) => (
          <button key={s} className={`chip ${filter === s ? 'active' : ''}`} onClick={() => setFilter(s)}>
            {s ? titleCase(s) : 'All'}
          </button>
        ))}
      </div>

      <Alert>{list.error}</Alert>
      {list.loading ? <p className="muted">Loading…</p> : list.items.length === 0 ? (
        <Empty>No maintenance requests here.</Empty>
      ) : (
        <div className="list">
          {list.items.map((m) => (
            <article key={m.id} className="card item">
              <div className="item-head">
                <h3>{m.title}</h3>
                <Badge value={m.status} />
              </div>
              <p className="meta">
                {titleCase(m.type)} · Requested {formatDate(m.created_at)}
                {m.preferred_date && ` · Preferred ${formatDate(m.preferred_date)}`}
                {isStaff && ` · ${m.resident_name}, House ${m.house_no}`}
              </p>
              <p>{m.description}</p>
              {!isAdmin && (m.scheduled_date || m.assigned_to || m.admin_remarks) && (
                <p className="remarks">
                  {m.scheduled_date && <>📅 Scheduled for <strong>{formatDate(m.scheduled_date)}</strong>. </>}
                  {m.assigned_to && <>👷 Assigned to <strong>{m.assigned_to}</strong>. </>}
                  {m.admin_remarks}
                </p>
              )}

              {isAdmin ? (
                <form className="admin-row" onSubmit={(e) => update(m.id, e)}>
                  <select name="status" defaultValue={m.status}>{STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select>
                  <input name="scheduled_date" type="date" defaultValue={m.scheduled_date || ''} title="Scheduled date" />
                  <input name="assigned_to" defaultValue={m.assigned_to || ''} placeholder="Assign to (staff/vendor)" />
                  <input name="admin_remarks" defaultValue={m.admin_remarks || ''} placeholder="Remarks" />
                  <button className="btn btn-primary">Update</button>
                  <button type="button" className="btn btn-ghost" onClick={() => cancel(m.id)}>Delete</button>
                </form>
              ) : isMember && m.status === 'pending' && (
                <button className="btn btn-ghost small" onClick={() => cancel(m.id)}>Cancel request</button>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
