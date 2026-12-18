import { useState } from 'react';
import api, { errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { Alert, PageHeader, formData } from '../components/ui';

export default function Profile() {
  const { user, isMember, saveUser } = useAuth();
  const [msg, setMsg] = useState({ text: '', tone: 'ok' });

  async function onSubmit(e) {
    e.preventDefault();
    const body = formData(e);
    if (body.password && body.password !== body.confirm) return setMsg({ text: 'Passwords do not match', tone: 'danger' });
    if (!body.password) delete body.password;
    delete body.confirm;
    try {
      const { data } = await api.put('/auth/me', body);
      saveUser(data);
      e.target.password.value = '';
      e.target.confirm.value = '';
      setMsg({ text: 'Profile saved', tone: 'ok' });
    } catch (err) {
      setMsg({ text: errorMessage(err), tone: 'danger' });
    }
  }

  return (
    <>
      <PageHeader title="My Profile" subtitle={user.email} />
      <form className="card form grid-2 narrow" onSubmit={onSubmit}>
        <Alert tone={msg.tone}>{msg.text}</Alert>
        <label className="span-2">Full name<input name="name" defaultValue={user.name} required /></label>
        <label>Phone<input name="phone" defaultValue={user.phone || ''} /></label>
        {isMember && <label>Family members<input name="family_members" type="number" min="1" defaultValue={user.family_members} /></label>}
        {isMember && <label>Block / Street<input name="block" defaultValue={user.block || ''} /></label>}
        {isMember && <label>House no.<input name="house_no" defaultValue={user.house_no || ''} required /></label>}
        <h3 className="span-2">Change password</h3>
        <label>New password<input name="password" type="password" minLength={6} autoComplete="new-password" /></label>
        <label>Confirm<input name="confirm" type="password" minLength={6} autoComplete="new-password" /></label>
        <button className="btn btn-primary span-2">Save changes</button>
      </form>
    </>
  );
}
