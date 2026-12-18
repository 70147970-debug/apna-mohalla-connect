import { Link, Navigate, useParams } from 'react-router-dom';
import { Alert } from '../components/ui';
import { ROLES } from '../roles';
import { RoleHeader } from './Login';

// The app doesn't send emails, so a person above you issues a temporary password,
// which you then change from My Profile.
const HELP = {
  member: 'Ask your society administrator to reset your password. They will give you a temporary password from the Residents page.',
  owner: 'Contact the Apna Mohalla system administrator. After confirming it is you, they will give you a temporary password.',
  admin: 'Ask your society owner to reset your password. They will give you a temporary password from the Administrators page.',
};

export default function ForgotPassword() {
  const { role: roleKey } = useParams();
  const role = ROLES[roleKey];
  if (!role) return <Navigate to="/welcome" replace />;

  return (
    <div className="auth-page">
      <div className="auth-card fade-in">
        <RoleHeader role={role} title="Forgot your password?" />
        <Alert tone="info">{HELP[role.key]}</Alert>
        <p className="muted small">After signing in with the temporary password, set a new one under <strong>My Profile → Change password</strong>.</p>
        <Link to={`/login/${role.key}`} className="btn btn-primary">Back to sign in</Link>
      </div>
    </div>
  );
}
