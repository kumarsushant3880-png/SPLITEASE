import { NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useState } from 'react';
import { Activity, ArrowLeftRight, ChartNoAxesCombined, LayoutDashboard, LogOut, ReceiptText, UsersRound, WalletCards, ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const primaryLinks = [
  { to: '/dashboard', label: 'Overview', Icon: LayoutDashboard },
  { to: '/groups', label: 'My groups', Icon: UsersRound },
  { to: '/analytics', label: 'Analytics', Icon: ChartNoAxesCombined },
];

export default function AuthenticatedLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { groupId } = useParams();
  const [busy, setBusy] = useState(false);
  const activeGroupId = groupId || location.pathname.match(/^\/groups\/([^/]+)/)?.[1];

  async function logout() {
    setBusy(true);
    try { await signOut(); }
    finally { setBusy(false); navigate('/login', { replace: true }); }
  }

  return <div className="app-shell authenticated-shell">
    <aside className="app-sidebar">
      <div className="sidebar-brand-row">
        <NavLink className="brand" to="/dashboard" aria-label="SplitEase overview">
          <span className="brand-mark"><Activity size={19} strokeWidth={2.7} /></span>
          <span>SplitEase</span>
        </NavLink>
        <span className="brand-caption">ROOMMATE FINANCES</span>
      </div>

      <div className="sidebar-section-label">Workspace</div>
      <nav className="app-nav" aria-label="Main navigation">
        {primaryLinks.map(({ to, label, Icon }) => <NavLink className={({ isActive }) => `app-nav-link${isActive ? ' active' : ''}`} to={to} key={to}>
          <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
        </NavLink>)}
      </nav>

      {activeGroupId && <>
        <div className="sidebar-section-label group-nav-label">Current group</div>
        <nav className="app-nav group-nav" aria-label="Current group navigation">
          <NavLink end className={({ isActive }) => `app-nav-link${isActive ? ' active' : ''}`} to={`/groups/${activeGroupId}`}><ReceiptText size={18} /><span>Expenses</span></NavLink>
          <NavLink className={({ isActive }) => `app-nav-link${isActive ? ' active' : ''}`} to={`/groups/${activeGroupId}/balances`}><WalletCards size={18} /><span>Balances</span></NavLink>
          <NavLink className={({ isActive }) => `app-nav-link${isActive ? ' active' : ''}`} to={`/groups/${activeGroupId}/settlements`}><ArrowLeftRight size={18} /><span>Settlements</span></NavLink>
        </nav>
      </>}

      <div className="sidebar-spacer" />
      <div className="profile-card">
        <NavLink className="profile-link" to="/account" aria-label="Open account profile">
          <span className="profile-avatar">{user?.name?.slice(0, 1).toUpperCase() || 'U'}</span>
          <span className="profile-copy"><strong>{user?.name}</strong><small>{user?.email}</small></span>
        </NavLink>
        <button type="button" className="signout-button" onClick={logout} disabled={busy} aria-label="Sign out">
          <LogOut size={17} /> <span>{busy ? 'Signing out…' : 'Sign out'}</span><ChevronRight className="signout-chevron" size={15} />
        </button>
      </div>
    </aside>

    <div className="app-main-column">
      <header className="mobile-topbar">
        <NavLink className="brand" to="/dashboard"><span className="brand-mark"><Activity size={18} /></span><span>SplitEase</span></NavLink>
        <NavLink className="mobile-account" to="/account"><span className="profile-avatar">{user?.name?.slice(0, 1).toUpperCase() || 'U'}</span><span className="sr-only">Account</span></NavLink>
      </header>
      <main className="app-content"><Outlet /></main>
      <footer className="app-footer"><span>SplitEase</span><span>Shared living, clearer spending.</span></footer>
    </div>
  </div>;
}
