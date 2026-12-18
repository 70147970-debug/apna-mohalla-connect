import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { Badge, PageHeader, Stat, formatDate, titleCase } from '../components/ui';
import { IconMapPin } from '../components/Icons';

// Society Owner: a read-only overview of the whole society plus links to what the owner manages
export default function OwnerDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [society, setSociety] = useState(null);

  useEffect(() => {
    api.get('/dashboard/stats').then(({ data }) => setStats(data)).catch(() => {});
    api.get('/societies/mine').then(({ data }) => setSociety(data)).catch(() => {});
  }, []);

  const c = stats?.complaints || {};
  const m = stats?.maintenance || {};

  return (
    <>
      <PageHeader
        title={`Assalam-o-Alaikum, ${user.name.split(' ')[0]}`}
        subtitle="Owner overview of your society. Day-to-day work is handled by your administrators."
      />

      {society && (
        <section className="card society-banner">
          <div>
            <h2>{society.name}</h2>
            {society.address && <p className="muted"><IconMapPin size={14} /> {society.address}</p>}
          </div>
          <div className="row">
            <Badge value={society.status} />
            <Link to="/society" className="btn btn-ghost small">Edit profile</Link>
          </div>
        </section>
      )}

      <div className="stats">
        <Stat label="Active members" value={stats?.residents?.active} to="/residents" tone="ok" />
        <Stat label="Members awaiting approval" value={stats?.residents?.pending} to="/residents" tone="warn" />
        <Stat label="Active administrators" value={stats?.admins?.active} to="/administrators" tone="info" />
        <Stat label="Open complaints" value={c.open} to="/complaints" tone="warn" />
        <Stat label="Complaints in progress" value={c.in_progress} to="/complaints" tone="info" />
        <Stat label="Pending maintenance" value={m.pending} to="/maintenance" tone="warn" />
      </div>

      {stats?.admins && !stats.admins.active && (
        <div className="alert alert-info">
          Your society has no active administrator yet. <Link to="/administrators">Add an administrator</Link> to approve
          members and handle complaints.
        </div>
      )}

      <div className="grid-2 gap">
        <section className="card">
          <div className="card-head">
            <h2>Open complaints</h2>
            <Link to="/complaints" className="small">View all</Link>
          </div>
          {!stats?.recentComplaints?.length && <p className="muted">No open complaints. 🎉</p>}
          {stats?.recentComplaints?.map((x) => (
            <article key={x.id} className="mini">
              <strong>{x.title}</strong>
              <div className="badges"><Badge value={x.priority} /><Badge value={x.status} /></div>
              <small className="muted">{titleCase(x.category)} · {x.resident_name}, House {x.house_no} · {formatDate(x.created_at)}</small>
            </article>
          ))}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Maintenance in progress</h2>
            <Link to="/maintenance" className="small">View all</Link>
          </div>
          {!stats?.recentMaintenance?.length && <p className="muted">Nothing pending.</p>}
          {stats?.recentMaintenance?.map((x) => (
            <article key={x.id} className="mini">
              <strong>{x.title}</strong>
              <div className="badges"><Badge value={x.status} /></div>
              <small className="muted">
                {x.resident_name}, House {x.house_no}
                {x.scheduled_date && ` · Scheduled ${formatDate(x.scheduled_date)}`}
                {x.assigned_to && ` · ${x.assigned_to}`}
              </small>
            </article>
          ))}
        </section>

        <section className="card span-2">
          <h2>Quick actions</h2>
          <div className="quick">
            <Link to="/administrators" className="btn">🛡️ Manage administrators</Link>
            <Link to="/society" className="btn">🏠 Society profile</Link>
            <Link to="/residents" className="btn">👥 View members</Link>
            <Link to="/announcements" className="btn">📢 View announcements</Link>
          </div>
        </section>
      </div>
    </>
  );
}
