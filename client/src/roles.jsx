import { IconHome, IconShield, IconUsers } from './components/Icons';

// The three ways into Apna Mohalla. `key` is used in URLs (/login/member) and sent to the
// server, which checks it against the account's real role. The choice is remembered only
// to pre-select it next time: it never grants any permission.
export const ROLES = {
  member: {
    key: 'member',
    title: 'Society Member',
    short: 'Member',
    Icon: IconUsers,
    description: 'Access your society community, announcements, complaints, services, and other facilities.',
    cta: 'Continue as Member',
    signup: { label: 'Create new account', hint: 'New to your society?' },
  },
  owner: {
    key: 'owner',
    title: 'Society Owner',
    short: 'Owner',
    Icon: IconHome,
    description: 'Manage your society, oversee operations, monitor activities, and manage society-related information.',
    cta: 'Continue as Owner',
    signup: { label: 'Register as owner', hint: 'Bringing a new society?' },
  },
  admin: {
    key: 'admin',
    title: 'Society Administrator',
    short: 'Administrator',
    Icon: IconShield,
    description: 'Manage society members, verify accounts, handle complaints, manage announcements, and control administrative operations.',
    cta: 'Continue as Administrator',
    signup: null, // administrators are created by their society owner
  },
};

export const ROLE_LIST = Object.values(ROLES);

// Database role → screen role
export const roleKeyOf = (dbRole) => (dbRole === 'resident' ? 'member' : dbRole);

const STORE = 'selectedRole';
export const rememberRole = (key) => localStorage.setItem(STORE, key);
export const lastRole = () => (ROLES[localStorage.getItem(STORE)] ? localStorage.getItem(STORE) : null);
