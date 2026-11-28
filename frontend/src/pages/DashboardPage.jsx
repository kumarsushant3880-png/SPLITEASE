import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChartNoAxesCombined, ChevronRight, CircleDollarSign, HandCoins, ReceiptText, UsersRound } from 'lucide-react';
import LoadingSkeleton from '../components/LoadingSkeleton.jsx';

const inr = (paise) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format((paise || 0) / 100);
const monthName = (key) => new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${key}-01T00:00:00.000Z`));
const categoryPalette = ['#b7ff45', '#8175ff', '#32d583', '#ff9800', '#54c8ff', '#f47ca7', '#a5e887', '#b9a8ff'];

function reportRange() {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  const date = (value) => value.toISOString().slice(0, 10);
  return { from: date(start), to: date(now), month: `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}` };
}

function MonthlyTrend({ rows }) {
  const width = 680, height = 230, left = 66, right = 18, top = 22, bottom = 38;
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const max = Math.max(1, ...rows.map((row) => row.totalPaise));
  const points = rows.map((row, index) => ({
    x: rows.length <= 1 ? left + plotWidth / 2 : left + (index / (rows.length - 1)) * plotWidth,
    y: top + plotHeight - (row.totalPaise / max) * plotHeight,
    ...row,
  }));
  const line = points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const dx = point.x - previous.x;
    return `${path} C ${previous.x + dx * .42} ${previous.y}, ${point.x - dx * .42} ${point.y}, ${point.x} ${point.y}`;
  }, '');
  const area = points.length ? `${line} L ${points.at(-1).x} ${top + plotHeight} L ${points[0].x} ${top + plotHeight} Z` : '';
  const gridValues = [max, max / 2, 0];
  if (!rows.length) return <p className="muted-copy chart-empty">No expense activity in this period yet.</p>;
  return <div className="line-chart-wrap">
    <svg className="line-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Monthly group expense totals for the recent six month period">
      <defs><linearGradient id="dashboard-area-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#b7ff45" stopOpacity=".23"/><stop offset="100%" stopColor="#b7ff45" stopOpacity="0"/></linearGradient><filter id="dashboard-glow"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      {gridValues.map((value, index) => { const y = top + (plotHeight * index / 2); return <g key={index}><line x1={left} y1={y} x2={width - right} y2={y} className="chart-grid-line"/><text x={left - 10} y={y + 4} textAnchor="end" className="chart-axis-label">{inr(value)}</text></g>; })}
      <path d={area} fill="url(#dashboard-area-fill)"/>
      {points.length > 1 && <path d={line} fill="none" stroke="#b7ff45" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" filter="url(#dashboard-glow)"/>}
      {points.map((point) => <g key={point.month}><title>{`${monthName(point.month)}: ${inr(point.totalPaise)} across ${point.expenseCount} expenses`}</title><circle cx={point.x} cy={point.y} r="4" fill="#0d2021" stroke="#c3ff67" strokeWidth="2.5"/><text x={point.x} y={height - 11} textAnchor="middle" className="chart-axis-label">{monthName(point.month)}</text></g>)}
    </svg>
  </div>;
}

function CategoryDonut({ rows }) {
  const chartRows = rows.length > 6 ? [
    ...rows.slice(0, 5),
    { category: 'Other categories', totalPaise: rows.slice(5).reduce((sum, row) => sum + row.totalPaise, 0) },
  ] : rows;
  const total = chartRows.reduce((sum, row) => sum + row.totalPaise, 0);
  let current = 0;
  const gradient = total ? chartRows.map((row, index) => {
    const start = current; current += (row.totalPaise / total) * 100;
    return `${categoryPalette[index % categoryPalette.length]} ${start}% ${current}%`;
  }).join(', ') : '#203332 0% 100%';
  return <div className="donut-layout">
    <div className="category-donut" style={{ '--donut-gradient': `conic-gradient(${gradient})` }} role="img" aria-label={`Category expense breakdown, ${inr(total)} total`}><div className="donut-center"><strong>{inr(total)}</strong><span>in period</span></div></div>
    <div className="donut-legend">{chartRows.length ? chartRows.map((row, index) => <div className="donut-legend-row" key={row.category}><i style={{ backgroundColor: categoryPalette[index % categoryPalette.length] }}/><span>{row.category}</span><strong>{inr(row.totalPaise)}</strong></div>) : <p className="muted-copy">No category totals to display.</p>}</div>
  </div>;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [summary, setSummary] = useState({ owed: 0, receive: 0, debts: [], expenses: [] });
  const [reports, setReports] = useState({ groupMonth: null, personalMonth: null, monthly: [], categories: [], groupTotals: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const range = useMemo(reportRange, []);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const groupsResult = await apiRequest('/v1/groups');
      const groupData = await Promise.all(groupsResult.groups.map(async (group) => {
        const [balances, expenses] = await Promise.all([
          apiRequest(`/v1/groups/${group.id}/balances`),
          apiRequest(`/v1/groups/${group.id}/expenses?limit=5&page=1`),
        ]);
        return { group, balances, expenses: expenses.expenses };
      }));
      const rangeQuery = new URLSearchParams({ from: range.from, to: range.to, basis: 'group' });
      const groupMonthQuery = new URLSearchParams({ month: range.month, basis: 'group' });
      const personalMonthQuery = new URLSearchParams({ month: range.month, basis: 'personal' });
      const [monthlyResult, categoryResult, groupReport, groupMonth, personalMonth] = await Promise.all([
        apiRequest(`/v1/reports/monthly?${rangeQuery}`),
        apiRequest(`/v1/reports/categories?${rangeQuery}`),
        apiRequest(`/v1/reports/groups?${rangeQuery}`),
        apiRequest(`/v1/reports/summary?${groupMonthQuery}`),
        apiRequest(`/v1/reports/summary?${personalMonthQuery}`),
      ]);

      let owed = 0, receive = 0;
      const debts = [], expenses = [];
      for (const item of groupData) {
        const mine = item.balances.members.find((member) => member.user.id === user.id);
        owed += mine?.amountOwedPaise || 0;
        receive += mine?.amountReceivablePaise || 0;
        debts.push(...item.balances.debts.map((debt) => ({ ...debt, group: item.group })));
        expenses.push(...item.expenses.map((expense) => ({ ...expense, group: item.group })));
      }
      setGroups(groupsResult.groups);
      setSummary({ owed, receive, debts, expenses: expenses.sort((a, b) => new Date(b.expenseDate) - new Date(a.expenseDate)).slice(0, 8) });
      setReports({ groupMonth, personalMonth, monthly: monthlyResult.months, categories: categoryResult.categories, groupTotals: groupReport.groups });
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, [range, user.id]);

  useEffect(() => {
    load();
    const listener = () => load();
    window.addEventListener('splitease:ledger-change', listener);
    return () => window.removeEventListener('splitease:ledger-change', listener);
  }, [load]);

  const monthLabel = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${range.month}-01T00:00:00Z`));
  const maxGroup = Math.max(1, ...reports.groupTotals.map((group) => group.totalPaise));

  return <section className="dashboard-wrap">
    <div className="dashboard-heading"><div><span className="eyebrow"><ChartNoAxesCombined size={14}/> Financial overview</span><h1>Good to see you, {user.name.split(' ')[0]}.</h1><p className="hero-copy">Your shared household picture, based on recorded expenses and repayments.</p></div><div className="dashboard-actions"><Link className="primary-link" to="/groups"><UsersRound size={16}/> Manage groups</Link><Link className="secondary-link" to="/analytics"><ChartNoAxesCombined size={16}/> Full analytics</Link></div></div>
    {error && <div className="dashboard-error"><p className="form-error" role="alert">{error}</p><button type="button" className="secondary-button" onClick={load} disabled={loading}>Try again</button></div>}
    {loading ? <div className="dashboard-loading" role="status"><div className="balance-summary-grid dashboard-summary">{[1,2,3,4].map((key) => <div className="balance-summary" key={key}><LoadingSkeleton rows={2} label="Loading balance"/></div>)}</div><div className="dashboard-sections"><div className="group-panel"><LoadingSkeleton rows={6} label="Loading reports"/></div><div className="group-panel"><LoadingSkeleton rows={6} label="Loading groups"/></div></div></div> : <>
      <div className="dashboard-period"><span className="period-live-dot"/> Group spending and your share for <strong>{monthLabel}</strong><span className="period-separator">·</span> balances include all recorded ledger activity</div>
      <div className="balance-summary-grid dashboard-summary dashboard-financial-cards">
        <article className="balance-summary summary-group-total"><span><CircleDollarSign size={15}/> Total group expenses</span><strong>{inr(reports.groupMonth?.totalPaise || 0)}</strong><small>Recorded household expenses this month</small></article>
        <article className="balance-summary summary-personal-share"><span><ReceiptText size={15}/> My total share</span><strong>{inr(reports.personalMonth?.totalPaise || 0)}</strong><small>Your participant shares this month</small></article>
        <article className="balance-summary summary-owed"><span><ArrowUpRight size={15}/> You owe</span><strong>{inr(summary.owed)}</strong><small>Outstanding amounts you need to pay</small></article>
        <article className="balance-summary summary-receivable"><span><ArrowDownLeft size={15}/> You are owed</span><strong>{inr(summary.receive)}</strong><small>Outstanding amounts due to you</small></article>
      </div>
      <div className="dashboard-chart-grid">
        <section className="group-panel chart-panel trend-panel"><div className="panel-heading"><div><span className="eyebrow">Six month view</span><h2>Monthly expenses</h2></div><span className="chart-period-tag">Group totals · INR</span></div><MonthlyTrend rows={reports.monthly}/></section>
        <section className="group-panel chart-panel category-panel"><div className="panel-heading"><div><span className="eyebrow">Where it goes</span><h2>Category breakdown</h2></div></div><CategoryDonut rows={reports.categories}/></section>
      </div>
      <div className="dashboard-sections dashboard-lower-grid">
        <section className="group-panel dashboard-group-spending"><div className="panel-heading"><div><span className="eyebrow">Across your flats</span><h2>Group spending</h2></div><Link to="/analytics">Explore <ChevronRight size={15}/></Link></div>
          {reports.groupTotals.length ? reports.groupTotals.slice(0, 6).map((group) => <div className="group-spend-row" key={group.groupId}><div className="group-spend-meta"><Link to={`/groups/${group.groupId}`}>{group.name}</Link><strong>{inr(group.totalPaise)}</strong></div><div className="group-spend-track"><span style={{ width: `${Math.max(group.totalPaise ? 3 : 0, group.totalPaise / maxGroup * 100)}%` }}/></div><small>{group.expenseCount} expense{group.expenseCount === 1 ? '' : 's'} in the selected period</small></div>) : <p className="muted-copy">No group expenses in the recent period.</p>}
        </section>
        <section className="group-panel dashboard-groups"><div className="panel-heading"><div><span className="eyebrow">Your spaces</span><h2>Your groups</h2></div><Link to="/groups">View all <ChevronRight size={15}/></Link></div>{groups.length ? groups.slice(0, 5).map((group) => <Link className="dashboard-list-row" to={`/groups/${group.id}`} key={group.id}><span className="group-avatar-mini">{group.name.slice(0, 1).toUpperCase()}</span><span className="dashboard-row-copy"><b>{group.name}</b><small>{group.members.length} members · owner {group.owner.name}</small></span><ChevronRight size={17}/></Link>) : <div className="compact-empty"><UsersRound size={20}/><p>No groups yet. Create one to get started.</p><Link to="/groups">Create a group</Link></div>}</section>
      </div>
      <section className="group-panel dashboard-recent"><div className="panel-heading"><div><span className="eyebrow">Latest ledger activity</span><h2>Recent expenses</h2></div>{groups[0] && <Link to={`/groups/${groups[0].id}`}>Open group <ChevronRight size={15}/></Link>}</div>
        {summary.expenses.length ? <div className="recent-table-scroll"><table className="recent-expense-table"><thead><tr><th>Expense</th><th>Group</th><th>Paid by</th><th>Date</th><th className="numeric-cell">Amount</th></tr></thead><tbody>{summary.expenses.map((expense) => <tr key={`${expense.group.id}-${expense.id}`}><td><span className="recent-expense-title"><span className="recent-category-mark"/>{expense.title}<small>{expense.category}</small></span></td><td><Link to={`/groups/${expense.group.id}`}>{expense.group.name}</Link></td><td>{expense.paidBy.name}</td><td>{new Date(expense.expenseDate).toLocaleDateString('en-IN')}</td><td className="numeric-cell">{inr(expense.amountPaise)}</td></tr>)}</tbody></table></div> : <div className="compact-empty"><ReceiptText size={20}/><p>No expenses recorded yet.</p><Link to="/groups">Open a group to add an expense</Link></div>}
      </section>
      {summary.debts.length > 0 && <section className="group-panel dashboard-debt-strip"><div className="panel-heading"><div><span className="eyebrow">Pairwise balances</span><h2>Who owes whom</h2></div><Link to={`/groups/${summary.debts[0].group.id}/balances`}>View balances <ChevronRight size={15}/></Link></div><div className="dashboard-debt-grid">{summary.debts.slice(0, 4).map((debt) => <div className="debt-row" key={`${debt.group.id}-${debt.from.id}-${debt.to.id}`}><span><b>{debt.from.name}</b> owes <b>{debt.to.name}</b><small>{debt.group.name}</small></span><strong>{inr(debt.amountPaise)}</strong></div>)}</div></section>}
    </>}
  </section>;
}
