import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChartNoAxesCombined, ChevronRight, CircleDollarSign, ReceiptText, UsersRound } from 'lucide-react';
import LoadingSkeleton from '../components/LoadingSkeleton.jsx';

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
  return <section className="dashboard-wrap"><div className="dashboard-heading"><div><span className="eyebrow">Your SplitEase overview</span><h1>Welcome, {user.name.split(' ')[0]}.</h1><p className="hero-copy">A live view of your roommate groups and shared spending.</p></div><div className="dashboard-actions"><Link className="primary-link" to="/groups"><UsersRound size={16}/> Manage groups</Link><Link className="secondary-link" to="/analytics"><ChartNoAxesCombined size={16}/> Analytics</Link></div></div>
    {error && <div className="dashboard-error"><p className="form-error" role="alert">{error}</p><button type="button" className="secondary-button" onClick={load} disabled={loading}>Try again</button></div>}
    {loading ? <div className="dashboard-loading" role="status"><div className="balance-summary-grid dashboard-summary">{[1,2,3].map((i)=><div className="balance-summary" key={i}><LoadingSkeleton rows={2} label="Loading balance"/></div>)}</div><div className="dashboard-sections"><div className="group-panel"><LoadingSkeleton rows={4} label="Loading groups"/></div><div className="group-panel"><LoadingSkeleton rows={4} label="Loading balances"/></div></div></div> : <>
      <div className="balance-summary-grid dashboard-summary"><article className="balance-summary"><span><ArrowUpRight size={15}/> You owe</span><strong>{inr(summary.owed)}</strong><small>Total due across your groups</small></article><article className="balance-summary"><span><ArrowDownLeft size={15}/> You should receive</span><strong>{inr(summary.receive)}</strong><small>Total owed to you across groups</small></article><article className="balance-summary"><span><CircleDollarSign size={15}/> Your net</span><strong>{inr(summary.receive-summary.owed)}</strong><small>Receivable minus payable</small></article></div>
      <div className="dashboard-sections"><section className="group-panel"><div className="panel-heading"><h2><UsersRound size={18}/> Your groups</h2><Link to="/groups">View all <ChevronRight size={15}/></Link></div>{groups.length ? groups.map((g)=><Link className="dashboard-list-row" to={`/groups/${g.id}`} key={g.id}><span className="group-avatar-mini">{g.name.slice(0,1).toUpperCase()}</span><span className="dashboard-row-copy"><b>{g.name}</b><small>{g.members.length} members · owner {g.owner.name}</small></span><ChevronRight size={17}/></Link>) : <div className="compact-empty"><UsersRound size={20}/><p>No groups yet. Create one to get started.</p><Link to="/groups">Create a group</Link></div>}</section>
        <section className="group-panel"><div className="panel-heading"><h2><ArrowLeftRight size={18}/> Outstanding debts</h2>{groups[0]&&<Link to={`/groups/${groups[0].id}/balances`}>Balances</Link>}</div>{summary.debts.length ? summary.debts.slice(0,5).map((d,i)=><p className="debt-row" key={`${d.group.id}-${d.from.id}-${d.to.id}-${i}`}><span><b>{d.from.name}</b> owes <b>{d.to.name}</b><small>{d.group.name}</small></span><strong>{inr(d.amountPaise)}</strong></p>) : <p className="muted-copy compact-empty">No outstanding debts.</p>}</section></div>
      <section className="group-panel dashboard-recent"><div className="panel-heading"><h2><ReceiptText size={18}/> Recent expenses</h2>{groups[0]&&<Link to={`/groups/${groups[0].id}`}>Open group</Link>}</div>{summary.expenses.length ? summary.expenses.map(e=><p className="debt-row" key={`${e.group.id}-${e.id}`}><span><b>{e.title}</b><small>{e.group.name} · {e.category} · paid by {e.paidBy.name}</small></span><strong>{inr(e.amountPaise)}</strong></p>) : <p className="muted-copy compact-empty">No expenses recorded yet.</p>}</section>
    </>}</section>;
}
