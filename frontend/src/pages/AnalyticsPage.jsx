import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, downloadCsv } from '../api/client.js';
import { ChartNoAxesCombined, Download, Layers3, ReceiptText, Sparkles } from 'lucide-react';
import LoadingSkeleton from '../components/LoadingSkeleton.jsx';

const inr = (paise) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);
const dateInput = (date) => date.toISOString().slice(0, 10);
function initialRange() {
  const now = new Date(); const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  return { from: dateInput(start), to: dateInput(now) };
}
function reportQuery({ mode, month, from, to, groupId, basis }) {
  const query = new URLSearchParams({ basis });
  if (mode === 'month') query.set('month', month);
  else { query.set('from', from); query.set('to', to); }
  if (groupId) query.set('groupId', groupId);
  return query.toString();
}
function monthLabel(month) {
  return new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
}

export default function AnalyticsPage() {
  const range = useMemo(initialRange, []);
  const now = new Date();
  const [mode, setMode] = useState('range'); const [month, setMonth] = useState(`${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`);
  const [from, setFrom] = useState(range.from); const [to, setTo] = useState(range.to); const [groupId, setGroupId] = useState(''); const [basis, setBasis] = useState('group');
  const [groups, setGroups] = useState([]); const [summary, setSummary] = useState(null); const [categoryRows, setCategoryRows] = useState([]); const [monthlyRows, setMonthlyRows] = useState([]); const [groupRows, setGroupRows] = useState([]);
  const [loading, setLoading] = useState(true); const [exporting, setExporting] = useState(false); const [error, setError] = useState(''); const [exportError, setExportError] = useState(''); const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (mode === 'range' && (!from || !to)) return;
    const query = reportQuery({ mode, month, from, to, groupId, basis });
    setLoading(true); setError(''); setNotice('');
    try {
      const [groupResult, summaryResult, categoriesResult, monthlyResult, groupsResult] = await Promise.all([
        apiRequest('/v1/groups'), apiRequest(`/v1/reports/summary?${query}`), apiRequest(`/v1/reports/categories?${query}`),
        apiRequest(`/v1/reports/monthly?${query}`), apiRequest(`/v1/reports/groups?${query}`),
      ]);
      setGroups(groupResult.groups); setSummary(summaryResult); setCategoryRows(categoriesResult.categories); setMonthlyRows(monthlyResult.months); setGroupRows(groupsResult.groups);
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, [mode, month, from, to, groupId, basis]);

  useEffect(() => { load(); const listener = () => load(); window.addEventListener('splitease:ledger-change', listener); return () => window.removeEventListener('splitease:ledger-change', listener); }, [load]);

  const chartMonths = useMemo(() => {
    if (!summary?.period) return [];
    const start = new Date(summary.period.from); const end = new Date(summary.period.toExclusive); const totals = new Map(monthlyRows.map((row) => [row.month, row])); const rows = [];
    for (let cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1)); cursor < end; cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1))) {
      const key = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}`; rows.push(totals.get(key) || { month: key, totalPaise: 0, expenseCount: 0 });
    }
    return rows;
  }, [summary, monthlyRows]);
  const highestMonth = Math.max(1, ...chartMonths.map((row) => row.totalPaise)); const highestCategory = Math.max(1, ...categoryRows.map((row) => row.totalPaise));

  async function exportReport() {
    setExporting(true); setExportError(''); setNotice('');
    try {
      const query = reportQuery({ mode, month, from, to, groupId, basis });
      const blob = await downloadCsv(`/v1/reports/export.csv?${query}`); const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
      anchor.href = url; anchor.download = 'splitease-expenses.csv'; document.body.append(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setNotice('CSV export downloaded. It includes full expense totals and each participant’s share.');
    } catch (requestError) { setExportError(requestError.message); }
    finally { setExporting(false); }
  }

  return <section className="groups-page analytics-page">
    <div className="page-heading"><div><span className="eyebrow"><ChartNoAxesCombined size={14}/> Spending insights</span><h1>Analytics</h1><p className="hero-copy">Reports use saved expense records only. Repayments do not add to spending totals.</p></div><button type="button" className="primary-button export-button" onClick={exportReport} disabled={loading || exporting || (mode === 'range' && (!from || !to))}>{exporting ? 'Preparing CSV...' : <><Download size={16}/> Export CSV</>}</button></div>

    <section className="group-panel analytics-filters" aria-label="Report filters">
      <label className="field-label">Period<select value={mode} onChange={(event) => setMode(event.target.value)}><option value="range">Date range</option><option value="month">Single month</option></select></label>
      {mode === 'month' ? <label className="field-label">Month<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} required /></label> : <><label className="field-label">From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} required /></label><label className="field-label">To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} required /></label></>}
      <label className="field-label">Group<select value={groupId} onChange={(event) => setGroupId(event.target.value)}><option value="">All my groups</option>{groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
      <label className="field-label">Spending basis<select value={basis} onChange={(event) => setBasis(event.target.value)}><option value="group">Full group expenses</option><option value="personal">My participant shares</option></select></label>
    </section>
    {error && <div className="analytics-error"><p className="form-error" role="alert">{error}</p><button className="secondary-button" type="button" onClick={load} disabled={loading}>Retry report</button></div>}
    {exportError && <p className="form-error" role="alert">CSV export failed: {exportError}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    {loading && !summary ? <section className="analytics-grid" role="status"><div className="group-panel"><LoadingSkeleton rows={7} label="Loading monthly report"/></div><div className="group-panel"><LoadingSkeleton rows={7} label="Loading category report"/></div></section> : summary && <>
      {loading && <p className="groups-state" role="status">Updating report filters...</p>}
      <p className="report-basis-note">Showing {basis === 'group' ? 'full group spending' : 'your share of participating expenses'}{groupId ? ` for ${groups.find((group) => group.id === groupId)?.name || 'this group'}` : ' across your active groups'}. Dates use UTC calendar days.</p>
      <div className="balance-summary-grid analytics-summary">
        <article className="balance-summary"><span>Selected period total</span><strong>{inr(summary.totalPaise)}</strong><small>{summary.expenseCount} expense records</small></article>
        <article className="balance-summary"><span>Current month total</span><strong>{inr(summary.currentMonth.totalPaise)}</strong><small>{summary.currentMonth.expenseCount} recorded expenses</small></article>
        <article className="balance-summary"><span>Previous month total</span><strong>{inr(summary.previousMonth.totalPaise)}</strong><small>{summary.previousMonth.expenseCount} recorded expenses</small></article>
        <article className="balance-summary"><span>Monthly change</span><strong>{summary.monthChangePercent === null ? '—' : `${summary.monthChangePercent > 0 ? '+' : ''}${summary.monthChangePercent}%`}</strong><small>{summary.comparisonAvailable ? `Comparable month-to-date change (first ${summary.currentMonthToDate.elapsedDays} UTC days)` : 'No previous-period spending to compare'}</small></article>
      </div>
      <div className="analytics-grid">
        <section className="group-panel analytics-panel"><div className="panel-heading"><h2><ChartNoAxesCombined size={18}/> Monthly spending trend</h2><span>{chartMonths.length} months</span></div>{chartMonths.length ? <div className="monthly-chart" role="img" aria-label="Monthly expense total bar chart">{chartMonths.map((row) => <div className="monthly-bar-column" key={row.month} title={`${monthLabel(row.month)}: ${inr(row.totalPaise)} (${row.expenseCount} expenses)`}><span className="monthly-bar-value">{inr(row.totalPaise)}</span><div className="monthly-bar-track"><span className="monthly-bar" style={{ height: `${Math.max(row.totalPaise ? 5 : 0, (row.totalPaise / highestMonth) * 100)}%` }} /></div><strong>{monthLabel(row.month)}</strong></div>)}</div> : <p className="muted-copy">No expenses in this period to chart.</p>}</section>
        <section className="group-panel analytics-panel"><div className="panel-heading"><h2><Sparkles size={18}/> Category breakdown</h2>{summary.highestCategory && <span>Highest: {summary.highestCategory.category}</span>}</div>{categoryRows.length ? <div className="analytics-bars">{categoryRows.map((row) => <div className="category-bar-row" key={row.category}><div><strong>{row.category}</strong><span>{inr(row.totalPaise)} · {row.expenseCount} expenses</span></div><span className="category-bar-track"><span className="category-bar" style={{ width: `${(row.totalPaise / highestCategory) * 100}%` }} /></span></div>)}</div> : <p className="muted-copy">No category spending for this period.</p>}</section>
        <section className="group-panel analytics-panel"><div className="panel-heading"><h2><Layers3 size={18}/> Group totals</h2><span>{groupRows.length} groups</span></div>{groupRows.length ? groupRows.map((row) => <div className="report-list-row" key={row.groupId}><Link to={`/groups/${row.groupId}`}>{row.name}</Link><span>{inr(row.totalPaise)}<small>{row.expenseCount} expenses</small></span></div>) : <p className="muted-copy">No group expenses for this period.</p>}</section>
        <section className="group-panel analytics-panel"><div className="panel-heading"><h2><ReceiptText size={18}/> Recent expenses</h2><span>{summary.recentExpenses.length}</span></div>{summary.recentExpenses.length ? summary.recentExpenses.map((expense) => <div className="report-list-row recent-report-row" key={expense.id}><span><strong>{expense.title}</strong><small><Link to={`/groups/${expense.group.id}`}>{expense.group.name}</Link> · {expense.category} · {new Date(expense.expenseDate).toLocaleDateString()}</small><small>Paid by {expense.paidBy}</small></span><b>{inr(expense.reportedAmountPaise)}</b></div>) : <p className="muted-copy">No expenses for the selected period.</p>}</section>
      </div>
    </>}
  </section>;
}
