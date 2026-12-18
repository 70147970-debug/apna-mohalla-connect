import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { onForegroundMessage } from '../firebase';

// `roles` limits a link to those DB roles; `superadmin` to the system administrator
const NAV = [
  { to: '/', label: 'Dashboard', icon: '🏠', end: true },
  { to: '/announcements', label: 'Announcements', icon: '📢' },
  { to: '/complaints', label: 'Complaints', icon: '📝' },
  { to: '/maintenance', label: 'Maintenance', icon: '🛠️' },
  { to: '/services', label: 'Community Services', icon: '🤝' },
  { to: '/residents', label: 'Residents', icon: '👥', roles: ['admin', 'owner'] },
  { to: '/administrators', label: 'Administrators', icon: '🛡️', roles: ['owner'] },
  { to: '/society', label: 'Society Profile', icon: '🏘️', roles: ['owner'] },
  { to: '/owner-requests', label: 'Owner Verification', icon: '✅', superadmin: true },
];

const ROLE_NAME = { admin: 'Society Administrator', owner: 'Society Owner' };

export default function Layout() {
  const { user, isSuperadmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState(null);

  // Recount unread notifications on every page change
  useEffect(() => {
    setMenuOpen(false);
    api.get('/notifications').then(({ data }) => setUnread(data.filter((n) => !n.is_read).length)).catch(() => {});
  }, [location.pathname]);

  // Show pushes that arrive while the app is open as a toast
  useEffect(() => onForegroundMessage((payload) => {
    setToast(payload.data || payload.notification);
    setUnread((n) => n + 1);
    setTimeout(() => setToast(null), 5000);
  }), []);

  return (
    <div className="shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <span className="brand-mark">AM</span>
          <div>
            <strong>Apna Mohalla</strong>
            <small>Connect</small>
          </div>
        </div>
        <nav>
          {NAV.filter((n) => (!n.roles || n.roles.includes(user.role)) && (!n.superadmin || isSuperadmin)).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="nav-link">
              <span aria-hidden>{n.icon}</span> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <NavLink to="/profile" className="nav-link">
            <span aria-hidden>👤</span> My Profile
          </NavLink>
          <button className="nav-link as-button" onClick={() => { logout(); navigate('/welcome'); }}>
            <span aria-hidden>🚪</span> Log out
          </button>
        </div>
      </aside>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" aria-label="Open menu" onClick={() => setMenuOpen(true)}>☰</button>
          <div className="topbar-user">
            <strong>{user.name}</strong>
            <small className="muted">
              {ROLE_NAME[user.role]
                ? `${ROLE_NAME[user.role]}${user.society_name ? ` · ${user.society_name}` : ''}`
                : `House ${user.house_no}${user.block ? `, Block ${user.block}` : ''}`}
            </small>
          </div>
          <NavLink to="/notifications" className="icon-btn bell" aria-label={`${unread} unread notifications`}>
            🔔{unread > 0 && <span className="dot">{unread > 9 ? '9+' : unread}</span>}
          </NavLink>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>

      {toast && (
        <div className="toast" role="status">
          <strong>{toast.title}</strong>
          <span>{toast.body}</span>
        </div>
      )}
    </div>
  );
}
