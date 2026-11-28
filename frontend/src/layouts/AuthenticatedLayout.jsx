import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { Activity, ArrowLeftRight, ChartNoAxesCombined, LayoutDashboard, LogOut, ReceiptText, UsersRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthenticatedLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const activeGroupId = useMemo(() => location.pathname.match(/^\/groups\/([^/]+)/)?.[1], [location.pathname]);

  async function logout() {
    setBusy(true);
    try { await signOut(); }
    finally { setBusy(false); navigate('/login', { replace: true }); }
  }

  const sectionLinks = [
    { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard, end: true },
    { to: '/groups', label: 'Groups', Icon: UsersRound, end: true },
    { to: activeGroupId ? `/groups/${activeGroupId}` : '/groups', label: 'Expenses', Icon: ReceiptText, end: true, contextual: true },
    { to: activeGroupId ? `/groups/${activeGroupId}/balances` : '/groups', label: 'Settlements', Icon: ArrowLeftRight, end: true, contextual: true },
    { to: '/analytics', label: 'Analytics', Icon: ChartNoAxesCombined, end: true },
  ];

  return <div className="authenticated-shell">
    <header className="app-sidebar">
      <div className="sidebar-brand-row">
        <Link className="brand" to="/dashboard" aria-label="SplitEase dashboard"><span className="brand-mark"><Activity size={19} strokeWidth={2.7}/></span><span>SplitEase</span></Link>
        <span className="brand-caption">ROOMMATE FINANCES</span>
      </div>
      <nav className="app-nav" aria-label="Main navigation">
        {sectionLinks.map(({to,label,Icon,end,contextual}) => <NavLink key={label} end={end} to={to} title={contextual && !activeGroupId ? 'Choose a group to view its ledger' : undefined} className={({isActive}) => `app-nav-link${isActive && (!contextual || activeGroupId) ? ' active' : ''}`}>
          <Icon size={17} strokeWidth={1.9}/><span>{label}</span>
        </NavLink>)}
      </nav>
      <div className="profile-card">
        <Link className="profile-link" to="/account" aria-label="Open account profile"><span className="profile-avatar">{user?.name?.slice(0,1).toUpperCase() || 'U'}</span><span className="profile-copy"><strong>{user?.name}</strong><small>{user?.email}</small></span></Link>
        <button type="button" className="signout-button" onClick={logout} disabled={busy} aria-label="Sign out" title="Sign out"><LogOut size={17}/><span>{busy ? 'Signing out…' : 'Sign out'}</span></button>
      </div>
    </header>
    <main className="app-content"><Outlet/></main>
  </div>;
}
