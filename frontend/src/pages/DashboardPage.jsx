import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const inr = (p) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(p / 100);
export default function DashboardPage() {
  const { user } = useAuth(); const [groups, setGroups] = useState([]); const [summary, setSummary] = useState({ owed: 0, receive: 0, debts: [], expenses: [] });
  const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await apiRequest('/v1/groups'); setGroups(result.groups);
      const data = await Promise.all(result.groups.map(async (g) => {
        const [b, e] = await Promise.all([apiRequest(`/v1/groups/${g.id}/balances`), apiRequest(`/v1/groups/${g.id}/expenses?limit=5&page=1`)]);
        return { group: g, balance: b, expenses: e.expenses };
      }));
      let owed = 0, receive = 0; const debts = []; const expenses = [];
      for (const item of data) {
        const mine = item.balance.members.find((m) => m.user.id === user.id);
        owed += mine?.amountOwedPaise || 0; receive += mine?.amountReceivablePaise || 0;
        debts.push(...item.balance.debts.map((d) => ({ ...d, group: item.group })));
        expenses.push(...item.expenses.map((x) => ({ ...x, group: item.group })));
      }
      setSummary({ owed, receive, debts, expenses: expenses.sort((a,b) => new Date(b.expenseDate)-new Date(a.expenseDate)).slice(0,6) });
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [user.id]);
  useEffect(() => { load(); const listener=()=>load(); window.addEventListener('splitease:ledger-change',listener); return ()=>window.removeEventListener('splitease:ledger-change',listener); }, [load]);
  return <section className="dashboard-wrap"><div className="dashboard-heading"><div><span className="eyebrow">Your SplitEase</span><h1>Welcome, {user.name.split(' ')[0]}.</h1><p className="hero-copy">Your groups and shared spending, all in one place.</p></div><div className="dashboard-actions"><Link className="primary-link" to="/groups">Manage groups</Link><Link className="secondary-link" to="/analytics">View analytics</Link></div></div>
    {error && <div className="dashboard-error"><p className="form-error" role="alert">{error}</p><button type="button" className="secondary-button" onClick={load} disabled={loading}>Try again</button></div>}
    {loading ? <p className="groups-state" role="status">Loading your dashboard...</p> : <>
      <div className="balance-summary-grid dashboard-summary"><article className="balance-summary"><span>You owe</span><strong>{inr(summary.owed)}</strong></article><article className="balance-summary"><span>You should receive</span><strong>{inr(summary.receive)}</strong></article><article className="balance-summary"><span>Your net</span><strong>{inr(summary.receive-summary.owed)}</strong></article></div>
      <div className="dashboard-sections"><section className="group-panel"><div className="panel-heading"><h2>Your groups</h2><Link to="/groups">View all</Link></div>{groups.length ? groups.map((g)=><Link className="dashboard-list-row" to={`/groups/${g.id}`} key={g.id}><span><b>{g.name}</b><small>{g.members.length} members · owner {g.owner.name}</small></span><span>›</span></Link>) : <p className="muted-copy">No groups yet. Create one to get started.</p>}</section>
        <section className="group-panel"><div className="panel-heading"><h2>Outstanding debts</h2>{groups[0]&&<Link to={`/groups/${groups[0].id}/balances`}>Balances</Link>}</div>{summary.debts.length ? summary.debts.slice(0,5).map((d,i)=><p className="debt-row" key={`${d.group.id}-${d.from.id}-${d.to.id}-${i}`}><span><b>{d.from.name}</b> owes <b>{d.to.name}</b><small>{d.group.name}</small></span><strong>{inr(d.amountPaise)}</strong></p>) : <p className="muted-copy">No outstanding debts.</p>}</section></div>
      <section className="group-panel dashboard-recent"><div className="panel-heading"><h2>Recent expenses</h2>{groups[0]&&<Link to={`/groups/${groups[0].id}`}>Open group</Link>}</div>{summary.expenses.length ? summary.expenses.map(e=><p className="debt-row" key={`${e.group.id}-${e.id}`}><span><b>{e.title}</b><small>{e.group.name} · {e.category} · paid by {e.paidBy.name}</small></span><strong>{inr(e.amountPaise)}</strong></p>) : <p className="muted-copy">No expenses recorded yet.</p>}</section>
    </>}</section>;
}
