import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { ArrowRight, ShieldCheck, UserRound } from 'lucide-react';

export default function AccountPage() {
  const { user } = useAuth();
  return <section className="groups-page account-page">
    <div className="page-heading"><div><span className="eyebrow"><UserRound size={14}/> Your profile</span><h1>Account</h1><p className="hero-copy">Review the account currently signed in to SplitEase.</p></div></div>
    <section className="group-panel account-profile" aria-labelledby="account-profile-heading">
      <span className="account-avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
      <div><h2 id="account-profile-heading">{user.name}</h2><p>{user.email}</p></div>
      <span className="role-tag"><ShieldCheck size={14}/>{user.role}</span>
    </section>
    <p className="muted-copy account-note">Account details are read-only here. Manage your roommate spaces from <Link to="/groups">Groups <ArrowRight size={14}/></Link>.</p>
  </section>;
}
