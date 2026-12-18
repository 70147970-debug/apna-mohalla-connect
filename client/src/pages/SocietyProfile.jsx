import { useEffect, useState } from 'react';
import api, { errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { Alert, Badge, PageHeader, formData, formatDate } from '../components/ui';

// Society Owner edits the society's name and address
export default function SocietyProfile() {
  const { saveUser, user } = useAuth();
  const [society, setSociety] = useState(null);
  const [msg, setMsg] = useState({ tone: 'ok', text: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/societies/mine').then(({ data }) => setSociety(data)).catch((err) => setMsg({ tone: 'danger', text: errorMessage(err) }));
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.put('/societies/mine', formData(e));
      setSociety((s) => ({ ...s, ...data }));
      saveUser({ ...user, society_name: data.name, society_address: data.address });
      setMsg({ tone: 'ok', text: 'Society profile saved' });
    } catch (err) {
      setMsg({ tone: 'danger', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Society Profile" subtitle="Members see this name when they sign up" />
      <Alert tone={msg.tone}>{msg.text}</Alert>
      {society && (
        <div className="grid-2 gap">
          <form className="card form" onSubmit={onSubmit}>
            <label>Society name<input name="name" defaultValue={society.name} required maxLength={150} /></label>
            <label>Address<input name="address" defaultValue={society.address || ''} maxLength={255} /></label>
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
          </form>
          <section className="card">
            <h2>Details</h2>
            <dl className="facts">
              <dt>Status</dt><dd><Badge value={society.status} /></dd>
              <dt>Registration no.</dt><dd>{society.registry_no || '—'}</dd>
              <dt>Active members</dt><dd>{society.members}</dd>
              <dt>Active administrators</dt><dd>{society.admins}</dd>
              <dt>On Apna Mohalla since</dt><dd>{formatDate(society.created_at)}</dd>
            </dl>
          </section>
        </div>
      )}
    </>
  );
}
