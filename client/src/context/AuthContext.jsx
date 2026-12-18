import { createContext, useContext, useEffect, useState } from 'react';
import api from '../api';
import { enablePushNotifications } from '../firebase';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);

  // Refresh the profile on load so role/status changes made by an admin are picked up
  useEffect(() => {
    if (!localStorage.getItem('token')) return;
    api.get('/auth/me').then(({ data }) => saveUser(data)).catch(() => {});
    // Refresh the device token only if permission was already given (don't prompt on page load)
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') enablePushNotifications();
  }, []);

  function saveUser(u) {
    localStorage.setItem('user', JSON.stringify(u));
    setUser(u);
  }

  // `role` is the screen the user signed in from (member / owner / admin). The server checks
  // it against the account's real role and refuses a mismatch.
  async function login(email, password, role) {
    const { data } = await api.post('/auth/login', { email, password, role });
    localStorage.setItem('token', data.token);
    saveUser(data.user);
    enablePushNotifications();
    return data.user;
  }

  function logout() {
    // Stop push notifications to this device. Pass the token explicitly: it is removed below
    // before axios's (async) request interceptor would read it.
    const token = localStorage.getItem('token');
    api.put('/auth/fcm-token', { token: null }, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  }

  const role = user?.role;
  const value = {
    user,
    isAdmin: role === 'admin',
    isOwner: role === 'owner',
    isMember: role === 'resident',
    isStaff: role === 'admin' || role === 'owner', // can view the whole society
    isSuperadmin: role === 'admin' && Boolean(user?.is_superadmin),
    login,
    logout,
    saveUser,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
