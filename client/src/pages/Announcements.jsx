import { useState } from 'react';
import api, { errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { Alert, Empty, PageHeader, formData, formatDate, useList } from '../components/ui';

export default function Announcements() {
  const { isAdmin } = useAuth();
  const list = useList('/announcements');
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');

  async function create(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = formData(e);
    body.is_pinned = body.is_pinned === 'on';
    try {
      await api.post('/announcements', body);
      list.reload(); // reload to keep pinned-first ordering
      form.reset();
      setShowForm(false);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function togglePin(a) {
    const { data } = await api.put(`/announcements/${a.id}`, { is_pinned: !a.is_pinned });
    list.replace(data);
  }

  async function remove(id) {
    if (!confirm('Delete this announcement?')) return;
    await api.delete(`/announcements/${id}`);
    list.remove(id);
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader
        title="Announcements"
        subtitle="Notices from the society management"
        action={isAdmin && (
          <button className="btn btn-primary" onClick={() => setShowForm((s) => !s)}>
            {showForm ? 'Cancel' : '+ New announcement'}
          </button>
        )}
      />

      {showForm && (
        <form className="card form" onSubmit={create}>
          <Alert>{error}</Alert>
          <label>Title<input name="title" required maxLength={150} placeholder="e.g. Water supply off on Sunday" /></label>
          <label>Message<textarea name="body" required rows={5} /></label>
          <div className="grid-2">
            <label>Show until (optional)<input name="expires_at" type="date" min={today} /></label>
            <label className="check"><input name="is_pinned" type="checkbox" /> Pin to top</label>
          </div>
          <p className="muted small">All active residents get a push notification when you publish.</p>
          <button className="btn btn-primary">Publish</button>
        </form>
      )}

      <Alert>{list.error}</Alert>
      {list.loading ? <p className="muted">Loading…</p> : list.items.length === 0 ? (
        <Empty>No announcements yet.</Empty>
      ) : (
        <div className="list">
          {list.items.map((a) => {
            const expired = a.expires_at && a.expires_at < today;
            return (
              <article key={a.id} className={`card item ${a.is_pinned ? 'pinned' : ''} ${expired ? 'faded' : ''}`}>
                <div className="item-head">
                  <h3>{a.is_pinned ? '📌 ' : ''}{a.title}</h3>
                  {expired && <span className="badge badge-muted">expired</span>}
                </div>
                <p className="meta">
                  {formatDate(a.created_at)}{a.author && ` · ${a.author}`}
                  {a.expires_at && ` · until ${formatDate(a.expires_at)}`}
                </p>
                <p className="pre">{a.body}</p>
                {isAdmin && (
                  <div className="row">
                    <button className="btn btn-ghost small" onClick={() => togglePin(a)}>{a.is_pinned ? 'Unpin' : 'Pin'}</button>
                    <button className="btn btn-ghost small" onClick={() => remove(a.id)}>Delete</button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
