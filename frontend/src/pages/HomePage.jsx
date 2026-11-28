import { Link } from 'react-router-dom';
import { Activity, ArrowRight, Check, CircleDollarSign, HandCoins, House, ReceiptText, ShieldCheck, UsersRound, WalletCards } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const features = [
  { Icon: House, title: 'One space per flat', detail: 'Keep roommate groups and their shared activity organized together.' },
  { Icon: ReceiptText, title: 'A clear expense record', detail: 'See who paid, who participated, and how each equal share was calculated.' },
  { Icon: HandCoins, title: 'Balances you can explain', detail: 'Follow the pairwise debt and repayment history from the real group ledger.' },
];

export default function HomePage() {
  const { user, status } = useAuth();
  return <div className="home-landing">
    <header className="public-header site-header">
      <Link className="brand" to="/" aria-label="SplitEase home"><span className="brand-mark"><Activity size={19} strokeWidth={2.7} /></span><span>SplitEase</span></Link>
      <div className="public-header-actions">
        {status === 'loading' ? <span className="status-pill" role="status">Checking session…</span> : user ? <Link className="primary-link" to="/dashboard">Open dashboard <ArrowRight size={16} /></Link> : <><Link className="secondary-link" to="/login">Sign in</Link><Link className="primary-link" to="/register">Get started <ArrowRight size={16} /></Link></>}
      </div>
    </header>
    <main>
      <section className="hero">
        <div>
          <span className="eyebrow"><span className="status-dot" /> A calmer way to share household costs</span>
          <h1>Shared living.<br /><span className="gradient-text">Clearer spending.</span></h1>
          <p className="hero-copy">SplitEase keeps your flat’s expenses, member balances, and repayments in one clear place, so everyone can understand the shared ledger.</p>
          <div className="hero-actions">
            {status === 'loading' ? <span className="status-pill" role="status">Checking your session…</span> : user ? <Link className="primary-link" to="/dashboard">Go to your dashboard <ArrowRight size={17} /></Link> : <><Link className="primary-link" to="/register">Create your account <ArrowRight size={17} /></Link><Link className="secondary-link" to="/login">I already have an account</Link></>}
          </div>
          <span className="status-pill"><ShieldCheck size={15} /> Private groups with member-only access</span>
        </div>
        <aside className="preview-card" aria-label="SplitEase product overview">
          <div className="preview-top"><span className="preview-title">Your household ledger</span><span className="preview-label">SPLITEASE</span></div>
          <div className="balance-box"><div className="balance-label">Shared costs, made understandable</div><div className="balance-value">A clearer picture, together.</div></div>
          <div className="activity">
            <div className="activity-row"><span className="avatar"><UsersRound size={18} /></span><span className="activity-main"><span className="activity-name">Roommate groups</span><span className="activity-sub">Keep each flat’s members and activity together</span></span><Check size={17} color="#16805a" /></div>
            <div className="activity-row"><span className="avatar"><CircleDollarSign size={18} /></span><span className="activity-main"><span className="activity-name">Equal expense shares</span><span className="activity-sub">Know how each expense is divided</span></span><Check size={17} color="#16805a" /></div>
            <div className="activity-row"><span className="avatar"><WalletCards size={18} /></span><span className="activity-main"><span className="activity-name">Balances and repayments</span><span className="activity-sub">Understand who owes whom and why</span></span><Check size={17} color="#16805a" /></div>
          </div>
        </aside>
      </section>
      <section className="feature-strip" aria-label="SplitEase features">{features.map(({ Icon, title, detail }) => <article className="feature-card" key={title}><span className="feature-icon"><Icon size={19} /></span><strong>{title}</strong><p>{detail}</p></article>)}</section>
    </main>
    <footer className="home-footer"><span>© SplitEase · Roommate expenses, made clearer.</span><span>Built for transparent shared living.</span></footer>
  </div>;
}
