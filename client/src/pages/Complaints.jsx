import { useState } from 'react';
import api, { errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { Alert, Badge, Empty, PageHeader, formData, formatDate, titleCase, useList } from '../components/ui';

const CATEGORIES = ['plumbing', 'electrical', 'security', 'cleanliness', 'noise', 'parking', 'other'];
const STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high'];

export default function Complaints() {
  const { isAdmin, isMember, isStaff } = useAuth();
  const [filter, setFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const list = useList(`/complaints${filter ? `?status=${filter}` : ''}`);

  async function create(e) {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      const { data } = await api.post('/complaints', formData(e));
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
      const { data } = await api.patch(`/complaints/${id}`, formData(e));
      list.replace(data);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  async function withdraw(id) {
    if (!confirm('Withdraw this complaint?')) return;
    try {
      await api.delete(`/complaints/${id}`);
      list.remove(id);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Complaints"
        subtitle={isAdmin ? 'Review and resolve resident complaints' : isStaff ? 'Complaints across your society (view only)' : 'Report an issue to the society management'}
        action={isMember && (
          <button className="btn btn-primary" onClick={() => setShowForm((s) => !s)}>
            {showForm ? 'Cancel' : '+ New complaint'}
          </button>
        )}
      />

      {showForm && (
        <form className="card form grid-2" onSubmit={create}>
          <Alert>{error}</Alert>
          <label className="span-2">Title<input name="title" required maxLength={150} placeholder="e.g. Street light not working" /></label>
          <label>Category
            <select name="category">{CATEGORIES.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</select>
          </label>
          <label>Priority
            <select name="priority" defaultValue="medium">{PRIORITIES.map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}</select>
          </label>
          <label className="span-2">Details<textarea name="description" required rows={4} placeholder="Where is the problem and since when?" /></label>
          <button className="btn btn-primary span-2">Submit complaint</button>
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
        <Empty>No complaints here.</Empty>
      ) : (
        <div className="list">
          {list.items.map((c) => (
            <article key={c.id} className="card item">
              <div className="item-head">
                <h3>{c.title}</h3>
                <div className="badges"><Badge value={c.priority} /><Badge value={c.status} /></div>
              </div>
              <p className="meta">
                {titleCase(c.category)} · {formatDate(c.created_at)}
                {isStaff && ` · ${c.resident_name}, House ${c.house_no}`}
              </p>
              <p>{c.description}</p>
              {c.admin_remarks && !isAdmin && <p className="remarks"><strong>Admin:</strong> {c.admin_remarks}</p>}

              {isAdmin ? (
                <form className="admin-row" onSubmit={(e) => update(c.id, e)}>
                  <select name="status" defaultValue={c.status}>{STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select>
                  <select name="priority" defaultValue={c.priority}>{PRIORITIES.map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}</select>
                  <input name="admin_remarks" defaultValue={c.admin_remarks || ''} placeholder="Remarks for resident" />
                  <button className="btn btn-primary">Update</button>
                  <button type="button" className="btn btn-ghost" onClick={() => withdraw(c.id)}>Delete</button>
                </form>
              ) : isMember && c.status === 'open' && (
                <button className="btn btn-ghost small" onClick={() => withdraw(c.id)}>Withdraw</button>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
