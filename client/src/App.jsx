import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import RoleSelect from './pages/RoleSelect';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import Dashboard from './pages/Dashboard';
import Complaints from './pages/Complaints';
import Maintenance from './pages/Maintenance';
import Announcements from './pages/Announcements';
import Residents from './pages/Residents';
import Services from './pages/Services';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';
import SocietyProfile from './pages/SocietyProfile';
import Administrators from './pages/Administrators';
import OwnerRequests from './pages/OwnerRequests';

// Guards are for navigation only: the server checks every request against the user's real role.
// roles: DB roles allowed ('resident' | 'owner' | 'admin'); superadmin: system administrator only.
function Protected({ children, roles, superadmin = false }) {
  const { user, isSuperadmin } = useAuth();
  if (!user) return <Navigate to="/welcome" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  if (superadmin && !isSuperadmin) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const { user } = useAuth();
  const guest = (el) => (user ? <Navigate to="/" replace /> : el);
  return (
    <Routes>
      <Route path="/welcome" element={guest(<RoleSelect />)} />
      <Route path="/login" element={<Navigate to="/welcome" replace />} />
      <Route path="/login/:role" element={guest(<Login />)} />
      <Route path="/register" element={<Navigate to="/register/member" replace />} />
      <Route path="/register/:role" element={guest(<Register />)} />
      <Route path="/forgot/:role" element={guest(<ForgotPassword />)} />

      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="complaints" element={<Complaints />} />
        <Route path="maintenance" element={<Maintenance />} />
        <Route path="announcements" element={<Announcements />} />
        <Route path="services" element={<Services />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
        <Route path="residents" element={<Protected roles={['admin', 'owner']}><Residents /></Protected>} />
        <Route path="society" element={<Protected roles={['owner']}><SocietyProfile /></Protected>} />
        <Route path="administrators" element={<Protected roles={['owner']}><Administrators /></Protected>} />
        <Route path="owner-requests" element={<Protected superadmin><OwnerRequests /></Protected>} />
      </Route>
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}
