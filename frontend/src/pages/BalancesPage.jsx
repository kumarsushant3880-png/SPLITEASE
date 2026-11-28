import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign, HandCoins, History, UsersRound } from 'lucide-react';
import LoadingSkeleton from '../components/LoadingSkeleton.jsx';

const inr = (paise) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);
function amountToPaise(value) {
  const match = String(value).trim().match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return NaN;
  const paise = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  return Number.isSafeInteger(paise) ? paise : NaN;
}
export default function BalancesPage() {
  const { groupId } = useParams(); const { user } = useAuth();
  const [group, setGroup] = useState(null); const [balances, setBalances] = useState(null); const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true); const [sending, setSending] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [amount, setAmount] = useState(''); const [note, setNote] = useState('');
  const sendingRef = useRef(false); const idempotencyKey = useRef(crypto.randomUUID());
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [g, b, s] = await Promise.all([
        apiRequest(`/v1/groups/${groupId}`), apiRequest(`/v1/groups/${groupId}/balances`), apiRequest(`/v1/groups/${groupId}/settlements`),
      ]);
      setGroup(g.group); setBalances(b); setHistory(s.settlements);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, [groupId]);
  useEffect(() => { load(); const listener = () => load(); window.addEventListener('splitease:ledger-change', listener); return () => window.removeEventListener('splitease:ledger-change', listener); }, [load]);
  const me = balances?.members.find((m) => m.user.id === user.id);
  const myDebts = useMemo(() => balances?.debts.filter((d) => d.from.id === user.id) || [], [balances, user.id]);
  const myReceivables = useMemo(() => balances?.debts.filter((d) => d.to.id === user.id) || [], [balances, user.id]);
  const selectable = balances?.debts || [];
  const debt = selectable.find((d) => d.from.id === from && d.to.id === to);
  const amountPaise = amountToPaise(amount);
  useEffect(() => { if (!debt) setAmount(''); }, [debt]);
  async function submit(event) {
    event.preventDefault(); if (sendingRef.current) return; sendingRef.current = true; setSending(true); setError(''); setNotice('');
    try {
      await apiRequest(`/v1/groups/${groupId}/settlements`, { method: 'POST', body: { from, to, amount: amountPaise / 100, note, idempotencyKey: idempotencyKey.current } });
      idempotencyKey.current = crypto.randomUUID(); setAmount(''); setNote(''); setNotice('Settlement recorded. Balances are up to date.'); await load();
      window.dispatchEvent(new Event('splitease:ledger-change'));
    } catch (e) { setError(e.message); } finally { sendingRef.current = false; setSending(false); }
  }
  if (loading) return <section className="groups-page"><LoadingSkeleton rows={7} label="Loading balances"/></section>;
  if (error && !balances) return <section className="groups-page"><p className="form-error" role="alert">{error}</p><button className="secondary-button" onClick={load}>Try again</button></section>;
  if (!balances || !group) return null;
  return <section className="groups-page balances-page">
    <Link className="back-link" to={`/groups/${groupId}`}>← {group.name}</Link>
    <div className="page-heading"><div><span className="eyebrow"><CircleDollarSign size={14}/> Shared ledger</span><h1>Balances</h1><p className="hero-copy">Real totals from expenses and recorded repayments.</p></div></div>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    <div className="balance-summary-grid">
      <article className="balance-summary"><span><ArrowUpRight size={15}/> You owe</span><strong>{inr((me?.amountOwedPaise) || 0)}</strong><small>Your unpaid shares after repayments</small></article>
      <article className="balance-summary"><span><ArrowDownLeft size={15}/> You should receive</span><strong>{inr((me?.amountReceivablePaise) || 0)}</strong><small>Amounts other members owe you</small></article>
      <article className="balance-summary net-summary"><span><CircleDollarSign size={15}/> Net balance</span><strong>{inr(me?.netPaise || 0)}</strong><small>Positive means owed to you</small></article>
      <article className="balance-summary"><span><HandCoins size={15}/> Total group expenses</span><strong>{inr(balances.totalExpensePaise)}</strong></article>
    </div>
    <div className="balance-columns">
      <section className="group-panel"><div className="panel-heading"><h2><UsersRound size={18}/> Member balances</h2></div><div className="member-balance-list">{balances.members.map((m) => <article className="member-balance" key={m.user.id}><div><strong>{m.user.name}{m.user.id === user.id ? ' (you)' : ''}</strong><small>Paid {inr(m.paidPaise)} · Share {inr(m.sharePaise)}</small></div><b className={m.netPaise < 0 ? 'owe-text' : m.netPaise > 0 ? 'receive-text' : ''}>{m.netPaise > 0 ? `Receives ${inr(m.netPaise)}` : m.netPaise < 0 ? `Owes ${inr(-m.netPaise)}` : 'Settled up'}</b></article>)}</div></section>
      <div className="balance-right">
        <section className="group-panel"><h2><HandCoins size={18}/> Who owes whom</h2>{balances.debts.length ? balances.debts.map((d) => <p className="debt-row" key={`${d.from.id}-${d.to.id}`}><span><b>{d.from.name}</b> owes <b>{d.to.name}</b></span><strong>{inr(d.amountPaise)}</strong></p>) : <p className="muted-copy">No outstanding pairwise debts.</p>}</section>
        <form className="group-panel settlement-form" onSubmit={submit}><h2>Record a repayment</h2><label className="field-label">Payer (owes)<select value={from} onChange={(e) => { idempotencyKey.current = crypto.randomUUID(); setFrom(e.target.value); setTo(''); }} required><option value="">Choose a debtor</option>{[...new Map(selectable.map((d) => [d.from.id, d.from])).values()].map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="field-label">Receiver<select value={to} onChange={(e) => { idempotencyKey.current = crypto.randomUUID(); setTo(e.target.value); }} required><option value="">Choose a creditor</option>{selectable.filter((d) => d.from.id === from).map((d) => <option key={d.to.id} value={d.to.id}>{d.to.name} · due {inr(d.amountPaise)}</option>)}</select></label><label className="field-label">Amount (₹)<input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => { idempotencyKey.current = crypto.randomUUID(); setAmount(e.target.value); }} required /></label><label className="field-label">Note (optional)<input maxLength="240" value={note} onChange={(e) => { idempotencyKey.current = crypto.randomUUID(); setNote(e.target.value); }} /></label>{debt && Number.isSafeInteger(amountPaise) && amountPaise > debt.amountPaise && <p className="form-error">Payment exceeds the outstanding {inr(debt.amountPaise)}.</p>}<button className="primary-button" disabled={sending || !debt || !Number.isSafeInteger(amountPaise) || amountPaise <= 0 || amountPaise > (debt?.amountPaise || 0)}>{sending ? 'Recording...' : 'Record settlement'}</button></form>
      </div>
    </div>
    <section className="group-panel settlement-history"><div className="panel-heading"><h2><History size={18}/> Settlement history</h2><span>{history.length}</span></div>{history.length ? history.map((s) => <p className="debt-row" key={s.id}><span><b>{s.from.name}</b> paid <b>{s.to.name}</b>{s.note ? ` · ${s.note}` : ''}<small>{new Date(s.paidAt).toLocaleString()}</small></span><strong>{inr(s.amountPaise)}</strong></p>) : <p className="muted-copy">No repayments recorded yet.</p>}</section>
    <div className="personal-debt-lines"><span>You are owed: {inr(myReceivables.reduce((n, d) => n + d.amountPaise, 0))}</span><span>You owe: {inr(myDebts.reduce((n, d) => n + d.amountPaise, 0))}</span></div>
  </section>;
}
