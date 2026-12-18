import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../api';
import { Alert, formData } from '../components/ui';
import { ROLES, rememberRole } from '../roles';

// Brand mark + the chosen role, shown on every sign-in / sign-up screen
export function RoleHeader({ role, title, subtitle }) {
  const { Icon } = role;
  return (
    <>
      <div className="brand center">
        <span className="brand-mark">AM</span>
      </div>
      <span className="role-pill"><Icon size={16} /> {role.title}</span>
      <h1>{title}</h1>
      {subtitle && <p className="muted">{subtitle}</p>}
    </>
  );
}

export default function Login() {
  const { role: roleKey } = useParams();
  const role = ROLES[roleKey];
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!role) return <Navigate to="/welcome" replace />;

  async function onSubmit(e) {
    e.preventDefault();
    const { identifier, password } = formData(e);
    setBusy(true);
    setError('');
    try {
      await login(identifier.trim(), password, role.key); // server verifies the role
      rememberRole(role.key);
      navigate('/');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card fade-in">
        <RoleHeader role={role} title={`Sign in as ${role.short}`} subtitle="Welcome back to Apna Mohalla Connect" />
        <Alert>{error}</Alert>
        <form onSubmit={onSubmit} className="form">
          <label>Email or phone number
            <input name="identifier" required autoComplete="username" placeholder="you@example.com or 03XX-XXXXXXX" />
          </label>
          <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
          <div className="form-row-end">
            <Link to={`/forgot/${role.key}`} className="small">Forgot password?</Link>
          </div>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? <><span className="spinner" aria-hidden /> Signing in…</> : 'Sign in'}
          </button>
        </form>
        {role.signup ? (
          <p className="muted small">{role.signup.hint} <Link to={`/register/${role.key}`}>{role.signup.label}</Link></p>
        ) : (
          <p className="muted small">Administrator accounts are created by your society owner.</p>
        )}
        <p className="small"><Link to="/welcome">← Choose a different role</Link></p>
      </div>
    </div>
  );
}
