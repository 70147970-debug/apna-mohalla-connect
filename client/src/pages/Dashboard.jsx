import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { PageHeader, Stat, formatDate } from '../components/ui';
import OwnerDashboard from './OwnerDashboard';


// Members and administrators share this dashboard; owners get their own overview
export default function Dashboard() {
  const { isOwner } = useAuth();
  return isOwner ? <OwnerDashboard /> : <MemberAdminDashboard />;
}

function MemberAdminDashboard() {
  const { user, isAdmin, isSuperadmin } = useAuth();
  const [stats, setStats] = useState(null);
  const [news, setNews] = useState([]);

  useEffect(() => {
    api.get('/dashboard/stats').then(({ data }) => setStats(data)).catch(() => {});
    api.get('/announcements').then(({ data }) => setNews(data.slice(0, 3))).catch(() => {});
  }, []);

  const c = stats?.complaints || {};
  const m = stats?.maintenance || {};

  return (
    <>
      <PageHeader
        title={`Assalam-o-Alaikum, ${user.name.split(' ')[0]}`}
        subtitle={isAdmin ? "Here's what's happening across the society." : "Here's the latest from your mohalla."}
      />

      <div className="stats">
        {isSuperadmin && stats?.pendingOwners > 0 && <Stat label="Owners to verify" value={stats.pendingOwners} to="/owner-requests" tone="warn" />}
        {isAdmin && <Stat label="Pending approvals" value={stats?.residents?.pending} to="/residents" tone="warn" />}
        {isAdmin && <Stat label="Active residents" value={stats?.residents?.active} to="/residents" />}
        <Stat label="Open complaints" value={c.open} to="/complaints" tone="warn" />
        <Stat label="Complaints in progress" value={c.in_progress} to="/complaints" tone="info" />
        <Stat label="Pending maintenance" value={m.pending} to="/maintenance" tone="warn" />
        <Stat label="Scheduled maintenance" value={m.active} to="/maintenance" tone="info" />
        {!isAdmin && <Stat label="Resolved complaints" value={c.resolved} to="/complaints" tone="ok" />}
      </div>

      <div className="grid-2 gap">
        <section className="card">
          <div className="card-head">
            <h2>Latest announcements</h2>
            <Link to="/announcements" className="small">View all</Link>
          </div>
          {news.length === 0 && <p className="muted">No announcements yet.</p>}
          {news.map((a) => (
            <article key={a.id} className="news-item">
              <strong>{a.is_pinned ? '📌 ' : ''}{a.title}</strong>
              <p>{a.body.length > 160 ? a.body.slice(0, 160) + '…' : a.body}</p>
              <small className="muted">{formatDate(a.created_at)}</small>
            </article>
          ))}
        </section>

        <section className="card">
          <h2>Quick actions</h2>
          <div className="quick">
            {isAdmin ? (
              <>
                <Link to="/announcements" className="btn">📢 Post announcement</Link>
                <Link to="/residents" className="btn">👥 Review residents</Link>
                <Link to="/complaints" className="btn">📝 Handle complaints</Link>
                <Link to="/services" className="btn">🤝 Manage services</Link>
              </>
            ) : (
              <>
                <Link to="/complaints" className="btn">📝 File a complaint</Link>
                <Link to="/maintenance" className="btn">🛠️ Request maintenance</Link>
                <Link to="/services" className="btn">🤝 Book a service</Link>
                <Link to="/profile" className="btn">👤 Update profile</Link>
              </>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
