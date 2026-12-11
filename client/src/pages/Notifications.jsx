import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { Alert, Empty, PageHeader, formatDate, useList } from '../components/ui';
import { enablePushNotifications, pushSupported } from '../firebase';

export default function Notifications() {
  const list = useList('/notifications');
  const [permission, setPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [testMsg, setTestMsg] = useState(null);

  async function markAll() {
    await api.patch('/notifications/read-all');
    list.reload();
  }

  function open(n) {
    if (!n.is_read) api.patch(`/notifications/${n.id}/read`).catch(() => {});
  }

  async function enable() {
    await enablePushNotifications();
    setPermission(Notification.permission);
  }

  async function sendTest() {
    const { data } = await api.post('/notifications/test');
    list.reload();
    if (!data.pushEnabled) setTestMsg({ tone: 'danger', text: 'Saved in-app only: the server has no Firebase service account configured.' });
    else if (!data.deviceRegistered) setTestMsg({ tone: 'danger', text: 'Saved in-app only: this device has not registered for push. Click Enable first.' });
    else setTestMsg({ tone: 'ok', text: 'Push sent. It shows as a toast here, or as a system notification when this tab is in the background.' });
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        action={
          <div className="row">
            <button className="btn" onClick={sendTest}>Send test notification</button>
            {list.items.some((n) => !n.is_read) && <button className="btn" onClick={markAll}>Mark all read</button>}
          </div>
        }
      />

      {pushSupported && permission === 'default' && (
        <div className="alert alert-info row spread">
          <span>Turn on push notifications to get updates even when the app is closed.</span>
          <button className="btn btn-primary small" onClick={enable}>Enable</button>
        </div>
      )}
      {pushSupported && permission === 'denied' && (
        <Alert>Notifications are blocked for this site. Allow them from the padlock icon in the address bar, then reload.</Alert>
      )}
      {!pushSupported && <Alert tone="info">Push notifications are not configured for this app (Firebase keys missing in client/.env).</Alert>}
      {testMsg && <Alert tone={testMsg.tone}>{testMsg.text}</Alert>}

      {list.loading ? <p className="muted">Loading…</p> : list.items.length === 0 ? (
        <Empty>You're all caught up.</Empty>
      ) : (
        <div className="card list-flat">
          {list.items.map((n) => (
            <Link key={n.id} to={n.link || '/'} onClick={() => open(n)} className={`notif ${n.is_read ? '' : 'unread'}`}>
              <strong>{n.title}</strong>
              <span>{n.body}</span>
              <small className="muted">{formatDate(n.created_at)}</small>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
