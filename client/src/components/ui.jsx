import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../api';

// Loads a list from the API and exposes helpers to refresh or patch it locally
export function useList(url) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(url);
      setItems(data);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => { reload(); }, [reload]);

  const replace = (updated) => setItems((list) => list.map((x) => (x.id === updated.id ? updated : x)));
  const remove = (id) => setItems((list) => list.filter((x) => x.id !== id));
  const prepend = (item) => setItems((list) => [item, ...list]);
  return { items, loading, error, reload, replace, remove, prepend };
}

const TONES = {
  open: 'warn', pending: 'warn', requested: 'warn',
  in_progress: 'info', scheduled: 'info', confirmed: 'info',
  resolved: 'ok', completed: 'ok', active: 'ok',
  closed: 'muted', cancelled: 'muted', inactive: 'muted', rejected: 'danger',
  high: 'danger', medium: 'warn', low: 'muted',
};

export function Badge({ value }) {
  if (!value) return null;
  return <span className={`badge badge-${TONES[value] || 'muted'}`}>{String(value).replace('_', ' ')}</span>;
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

export function Alert({ children, tone = 'danger' }) {
  if (!children) return null;
  return <div className={`alert alert-${tone}`}>{children}</div>;
}

export const formatDate = (d) =>
  d ? new Date(d.replace(' ', 'T')).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

// Turns a form submit event into a plain object of its named fields
export const formData = (e) => Object.fromEntries(new FormData(e.currentTarget));

export const titleCase = (s) => String(s).replace('_', ' ').replace(/^\w/, (c) => c.toUpperCase());

// Number tile on the dashboards
export function Stat({ label, value, to, tone = '' }) {
  return (
    <Link to={to} className={`stat ${tone}`}>
      <span className="stat-value">{value ?? '–'}</span>
      <span className="stat-label">{label}</span>
    </Link>
  );
}
