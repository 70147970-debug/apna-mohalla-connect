import { useState } from 'react';
import api, { errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { Alert, Badge, Empty, PageHeader, formData, formatDate, useList } from '../components/ui';

export default function Services() {
  const { isAdmin, isMember, isStaff } = useAuth();
  const services = useList('/services');
  const bookings = useList('/services/bookings');
  const [showForm, setShowForm] = useState(false);
  const [booking, setBooking] = useState(null); // service id being booked
  const [error, setError] = useState('');
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);

  async function addService(e) {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      const { data } = await api.post('/services', formData(e));
      services.prepend(data);
      form.reset();
      setShowForm(false);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function toggleActive(s) {
    const { data } = await api.put(`/services/${s.id}`, { is_active: !s.is_active });
    services.replace(data);
  }

  async function removeService(id) {
    if (!confirm('Delete this service and its bookings?')) return;
    await api.delete(`/services/${id}`);
    services.remove(id);
    bookings.reload();
  }

  async function book(e) {
    e.preventDefault();
    try {
      const { data } = await api.post(`/services/${booking}/book`, formData(e));
      bookings.prepend(data);
      setBooking(null);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  async function setBookingStatus(b, status) {
    try {
      const { data } = await api.patch(`/services/bookings/${b.id}`, { status });
      bookings.replace(data);
    } catch (err) {
      alert(errorMessage(err));
    }
  }

  // Group the directory by category
  const groups = services.items.reduce((acc, s) => ({ ...acc, [s.category]: [...(acc[s.category] || []), s] }), {});

  return (
    <>
      <PageHeader
        title="Community Services"
        subtitle={isAdmin ? 'Manage the service directory and bookings' : isStaff ? 'Service directory and bookings (view only)' : 'Trusted service providers for residents'}
        action={isAdmin && (
          <button className="btn btn-primary" onClick={() => setShowForm((s) => !s)}>{showForm ? 'Cancel' : '+ Add service'}</button>
        )}
      />

      {showForm && (
        <form className="card form grid-2" onSubmit={addService}>
          <Alert>{error}</Alert>
          <label>Service name<input name="name" required placeholder="e.g. AC Repair" /></label>
          <label>Category<input name="category" required placeholder="e.g. Home Repair" list="cats" /></label>
          <datalist id="cats">{Object.keys(groups).map((c) => <option key={c} value={c} />)}</datalist>
          <label>Provider<input name="provider_name" /></label>
          <label>Phone<input name="phone" type="tel" /></label>
          <label>Available hours<input name="available_hours" placeholder="e.g. 9am - 6pm" /></label>
          <label>Description<input name="description" /></label>
          <button className="btn btn-primary span-2">Add service</button>
        </form>
      )}

      <Alert>{services.error}</Alert>
      {services.loading ? <p className="muted">Loading…</p> : services.items.length === 0 ? (
        <Empty>No services listed yet.</Empty>
      ) : Object.entries(groups).map(([cat, items]) => (
        <section key={cat} className="service-group">
          <h2>{cat}</h2>
          <div className="service-grid">
            {items.map((s) => (
              <article key={s.id} className={`card service ${s.is_active ? '' : 'faded'}`}>
                <h3>{s.name}</h3>
                {s.provider_name && <p className="meta">{s.provider_name}</p>}
                {s.description && <p>{s.description}</p>}
                <p className="small">
                  {s.phone && <>📞 <a href={`tel:${s.phone}`}>{s.phone}</a><br /></>}
                  {s.available_hours && <>🕒 {s.available_hours}</>}
                </p>
                {isAdmin ? (
                  <div className="row">
                    <button className="btn btn-ghost small" onClick={() => toggleActive(s)}>{s.is_active ? 'Hide' : 'Show'}</button>
                    <button className="btn btn-ghost small danger" onClick={() => removeService(s.id)}>Delete</button>
                  </div>
                ) : booking === s.id ? (
                  <form className="form compact" onSubmit={book}>
                    <input name="requested_date" type="date" min={tomorrow} defaultValue={tomorrow} required />
                    <input name="notes" placeholder="Notes (optional)" />
                    <div className="row">
                      <button className="btn btn-primary small">Confirm</button>
                      <button type="button" className="btn btn-ghost small" onClick={() => setBooking(null)}>Cancel</button>
                    </div>
                  </form>
                ) : isMember && (
                  <button className="btn small" onClick={() => setBooking(s.id)}>Book</button>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}

      <section className="card">
        <h2>{isStaff ? 'All bookings' : 'My bookings'}</h2>
        {bookings.items.length === 0 ? <p className="muted">No bookings yet.</p> : (
          <div className="table-wrap">
            <table className="responsive">
              <thead><tr><th>Service</th>{isStaff && <th>Resident</th>}<th>Date</th><th>Notes</th><th>Status</th><th /></tr></thead>
              <tbody>
                {bookings.items.map((b) => (
                  <tr key={b.id}>
                    <td data-label="Service">{b.service_name}</td>
                    {isStaff && <td data-label="Resident">{b.resident_name} <small className="muted">#{b.house_no}</small></td>}
                    <td data-label="Date">{formatDate(b.requested_date)}</td>
                    <td data-label="Notes">{b.notes || '—'}</td>
                    <td data-label="Status"><Badge value={b.status} /></td>
                    <td className="actions">
                      {isAdmin && b.status === 'requested' && <button className="btn btn-primary small" onClick={() => setBookingStatus(b, 'confirmed')}>Confirm</button>}
                      {isAdmin && b.status === 'confirmed' && <button className="btn btn-primary small" onClick={() => setBookingStatus(b, 'completed')}>Done</button>}
                      {(isAdmin || isMember) && ['requested', 'confirmed'].includes(b.status) && <button className="btn btn-ghost small" onClick={() => setBookingStatus(b, 'cancelled')}>Cancel</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
