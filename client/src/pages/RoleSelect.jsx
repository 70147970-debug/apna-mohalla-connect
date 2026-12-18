import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconArrowRight, IconCheck } from '../components/Icons';
import { ROLE_LIST, lastRole, rememberRole } from '../roles';

// First screen for anyone who isn't signed in: pick one role, then go to its login screen.
export default function RoleSelect() {
  const navigate = useNavigate();
  const [selected, setSelected] = useState(lastRole());

  function go(key) {
    rememberRole(key);
    navigate(`/login/${key}`);
  }

  return (
    <div className="auth-page">
      <div className="role-select">
        <div className="brand center">
          <span className="brand-mark">AM</span>
        </div>
        <h1>How would you like to access Apna-Mohalla?</h1>
        <p className="muted">Choose your role to continue. You can only use the role your account was created with.</p>

        <div className="role-grid" role="radiogroup" aria-label="Choose your role">
          {ROLE_LIST.map(({ key, title, description, cta, Icon }, i) => {
            const active = selected === key;
            return (
              <div
                key={key}
                role="radio"
                aria-checked={active}
                tabIndex={0}
                className={`role-card ${active ? 'selected' : ''}`}
                style={{ animationDelay: `${i * 80}ms` }}
                onClick={() => setSelected(key)}
                onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setSelected(key); } }}
              >
                {active && <span className="role-check" aria-hidden><IconCheck size={14} /></span>}
                <span className="role-icon"><Icon size={26} /></span>
                <h2>{title}</h2>
                <p>{description}</p>
                <button
                  type="button"
                  className={`btn ${active ? 'btn-primary' : 'btn-outline'} role-cta`}
                  onClick={(e) => { e.stopPropagation(); go(key); }}
                >
                  {cta} <IconArrowRight size={16} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
