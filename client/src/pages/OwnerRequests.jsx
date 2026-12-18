import { useState } from 'react';
import api, { errorMessage } from '../api';
import { Alert, Badge, Empty, PageHeader, formatDate, useList } from '../components/ui';

// System administrator: verify new Society Owners (and the societies they registered)
export default function OwnerRequests() {
  const [status, setStatus] = useState('pending');
  const list = useList(`/owners${status ? `?status=${status}` : ''}`);

  async function act(o, action) {
    const question = action === 'approve'
      ? `Approve ${o.name} as owner of "${o.society_name}"? Make sure the registration no. and CNIC check out.`
      : `Reject ${o.name}'s registration for "${o.society_name}"?`;
    if (!confirm(question)) return;
    try {
      const { data } = await api.post(`/owners/${o.id}/${action}`);
      status ? list.remove(o.id) : list.replace(data);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  async function resetPassword(o) {
    if (!confirm(`Give ${o.name} a new temporary password?`)) return;
    try {
      const { data } = await api.post(`/owners/${o.id}/reset-password`);
      prompt(`Temporary password for ${o.name}. Share it privately; they should change it from My Profile.`, data.temporaryPassword);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader title="Owner Verification" subtitle="Check each owner's details before their society goes live" />
      <div className="filters">
        {[['pending', 'Waiting'], ['active', 'Approved'], ['inactive', 'Rejected'], ['', 'All']].map(([s, label]) => (
          <button key={s} className={`chip ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>{label}</button>
        ))}
      </div>

      <Alert>{list.error}</Alert>
      {list.loading ? <p className="muted">Loading…</p> : list.items.length === 0 ? (
        <Empty>No owners here.</Empty>
      ) : (
        <div className="list">
          {list.items.map((o) => (
            <article key={o.id} className="card item">
              <div className="item-head">
                <h3>{o.society_name}</h3>
                <div className="badges"><Badge value={o.status} /></div>
              </div>
              <p className="meta">{o.society_address} · registered {formatDate(o.created_at)}</p>
              <dl className="facts">
                <dt>Owner</dt><dd>{o.name}</dd>
                <dt>Contact</dt><dd>{o.email} · {o.phone}</dd>
                <dt>Registration no.</dt><dd>{o.registry_no}</dd>
                <dt>CNIC</dt><dd>{o.owner_cnic}</dd>
              </dl>
              <div className="row">
                {o.status !== 'active' && <button className="btn btn-primary small" onClick={() => act(o, 'approve')}>Approve</button>}
                {o.status === 'pending' && <button className="btn btn-ghost small danger" onClick={() => act(o, 'reject')}>Reject</button>}
                {o.status === 'active' && <button className="btn btn-ghost small" onClick={() => resetPassword(o)}>Reset password</button>}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
