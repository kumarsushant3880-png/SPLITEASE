import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../api/client.js';
import { BusFront, Clapperboard, Coffee, CreditCard, House, MoreHorizontal, ReceiptText, ShoppingBag, ShoppingBasket, Zap } from 'lucide-react';
import LoadingSkeleton from './LoadingSkeleton.jsx';

const categories = ['Food', 'Groceries', 'Rent', 'Utilities', 'Transport', 'Shopping', 'Entertainment', 'Other'];
const today = (() => { const date = new Date(); const offset = date.getTimezoneOffset() * 60_000; return new Date(date.getTime() - offset).toISOString().slice(0, 10); })();
const initial = (userId) => ({ title: '', amount: '', category: 'Food', paidBy: userId, participants: [userId], expenseDate: today });
const money = (paise) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);
const categoryIcons = { Food: Coffee, Groceries: ShoppingBasket, Rent: House, Utilities: Zap, Transport: BusFront, Shopping: ShoppingBag, Entertainment: Clapperboard, Other: MoreHorizontal };
function amountToPaise(value) {
  const match = String(value).trim().match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return NaN;
  const paise = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  return Number.isSafeInteger(paise) ? paise : NaN;
}

export default function GroupExpenses({ group, currentUser }) {
  const groupId = group.id;
  const [expenses, setExpenses] = useState([]); const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1); const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [deletingId, setDeletingId] = useState(null);
  const mutationRef = useRef(false);
  const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [form, setForm] = useState(initial(currentUser.id)); const [editing, setEditing] = useState(null); const [selected, setSelected] = useState(null);
  const preview = useMemo(() => {
    const paise = amountToPaise(form.amount); const ids = [...form.participants].sort();
    if (!Number.isSafeInteger(paise) || paise <= 0 || ids.length === 0) return [];
    const each = Math.floor(paise / ids.length); const remainder = paise % ids.length;
    return ids.map((id, i) => ({ id, share: each + (i < remainder ? 1 : 0) }));
  }, [form.amount, form.participants]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const query = new URLSearchParams({ page: String(page), limit: '8' }); if (categoryFilter) query.set('category', categoryFilter);
      const result = await apiRequest(`/v1/groups/${groupId}/expenses?${query}`);
      setExpenses(result.expenses); setPagination(result.pagination);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, [groupId, page, categoryFilter]);
  useEffect(() => { load(); }, [load]);

  function toggleParticipant(id) { setForm((old) => ({ ...old, participants: old.participants.includes(id) ? old.participants.filter((item) => item !== id) : [...old.participants, id] })); }
  async function submit(event) {
    event.preventDefault(); if (mutationRef.current) return; mutationRef.current = true; setSaving(true); setError(''); setNotice('');
    const payload = { ...form, amount: Number(form.amount), expenseDate: new Date(`${form.expenseDate}T12:00:00.000Z`).toISOString() };
    try {
      await apiRequest(`/v1/groups/${groupId}/expenses${editing ? `/${editing.id}` : ''}`, { method: editing ? 'PATCH' : 'POST', body: payload });
      setNotice(editing ? 'Expense updated.' : 'Expense recorded.'); setEditing(null); setForm(initial(currentUser.id)); setPage(1); await load();
      window.dispatchEvent(new Event('splitease:ledger-change'));
    } catch (e) { setError(e.message); } finally { mutationRef.current = false; setSaving(false); }
  }
  function beginEdit(expense) {
    setEditing(expense); setSelected(null);
    setForm({ title: expense.title, amount: (expense.amountPaise / 100).toFixed(2), category: expense.category, paidBy: expense.paidBy.id, participants: expense.participants.map((p) => p.id), expenseDate: new Date(expense.expenseDate).toISOString().slice(0, 10) });
    document.getElementById('expense-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function remove(expense) {
    if (mutationRef.current || !window.confirm(`Delete expense: ${expense.title}?`)) return;
    mutationRef.current = true; setDeletingId(expense.id);
    setError(''); setNotice('');
    try { await apiRequest(`/v1/groups/${groupId}/expenses/${expense.id}`, { method: 'DELETE' }); setSelected(null); setNotice('Expense deleted.'); if (expenses.length === 1 && page > 1) setPage(page - 1); else await load(); window.dispatchEvent(new Event('splitease:ledger-change')); }
    catch (e) { setError(e.message); } finally { mutationRef.current = false; setDeletingId(null); }
  }
  const canManage = (expense) => expense.createdBy.id === currentUser.id || group.owner.id === currentUser.id;

  return <section className="expenses-section">
    <div className="expenses-heading"><div><span className="eyebrow">Shared spending</span><h2>Expenses</h2><p>Amounts are entered in rupees; splits are calculated in paise.</p></div><label className="filter-field">Category<select value={categoryFilter} onChange={(e) => { setPage(1); setCategoryFilter(e.target.value); }}><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label></div>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    <div className="expense-layout">
      <div className="expense-history">
        {loading ? <LoadingSkeleton rows={7} label="Loading expense history"/> : expenses.length === 0 ? <div className="groups-empty"><span className="feature-icon"><ReceiptText size={20}/></span><h3>No expenses yet</h3><p>Record the first shared cost using the form.</p></div> : expenses.map((expense) => { const Icon = categoryIcons[expense.category] || ReceiptText; return <button aria-label={`View ${expense.title}, ${expense.category}, paid by ${expense.paidBy.name}, ${money(expense.amountPaise)}`} className={`expense-row ${selected?.id === expense.id ? 'is-selected' : ''}`} key={expense.id} onClick={() => setSelected(expense)}><span className="expense-icon"><Icon size={18}/></span><span className="expense-row-main"><strong>{expense.title}</strong><small>{expense.category} · Paid by {expense.paidBy.name} · {new Date(expense.expenseDate).toLocaleDateString()}</small></span><strong className="expense-total">{money(expense.amountPaise)}</strong></button>; })}
        </div>
      <aside className="expense-side">
        <form id="expense-editor" className="group-panel expense-form" onSubmit={submit}>
          <h3>{editing ? 'Edit expense' : 'Add expense'}</h3>
          <label className="field-label">Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} minLength={2} maxLength={120} required /></label>
          <label className="field-label">Amount (₹)<input type="number" inputMode="decimal" step="0.01" min="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} aria-describedby="amount-hint" required /><span id="amount-hint" className="field-hint">Enter rupees; shares are calculated to the paise.</span></label>
          <label className="field-label">Category<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="field-label">Paid by<select value={form.paidBy} onChange={(e) => setForm({ ...form, paidBy: e.target.value })}>{group.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          <fieldset className="participant-field"><legend>Split between</legend>{group.members.map((m) => <label key={m.id}><input type="checkbox" checked={form.participants.includes(m.id)} onChange={() => toggleParticipant(m.id)} />{m.name}{m.id === form.paidBy ? ' (payer)' : ''}</label>)}</fieldset>
          <label className="field-label">Date<input type="date" value={form.expenseDate} onChange={(e) => setForm({ ...form, expenseDate: e.target.value })} required /></label>
          {form.paidBy && !form.participants.includes(form.paidBy) && <p className="form-error">The payer must be one of the selected participants.</p>}
          <div className="split-preview"><strong>Equal split preview</strong>{preview.length ? preview.map((s) => <span key={s.id}>{group.members.find((m) => m.id === s.id)?.name}: {money(s.share)}</span>) : <small>Choose participants and enter an amount.</small>}</div>
          <div className="expense-form-actions"><button className="primary-button" disabled={saving || !form.participants.length || !form.participants.includes(form.paidBy)}>{saving ? 'Saving...' : editing ? 'Save changes' : 'Record expense'}</button>{editing && <button type="button" className="secondary-button" onClick={() => { setEditing(null); setForm(initial(currentUser.id)); }}>Cancel</button>}</div>
        </form>
        {selected && <section className="group-panel expense-detail"><div className="expense-detail-title"><div><span className="eyebrow">Expense details</span><h3>{selected.title}</h3></div><button className="text-button" onClick={() => setSelected(null)}>Close</button></div>
          <p><strong>{money(selected.amountPaise)}</strong> · {selected.category}</p><p>Paid by {selected.paidBy.name} · {new Date(selected.expenseDate).toLocaleDateString()}</p>
          <div className="split-preview"><strong>Shares</strong>{selected.splits.map((s) => <span key={s.user.id}>{s.user.name}: {money(s.amountPaise)}</span>)}</div>
          {canManage(selected) && <div className="expense-form-actions"><button type="button" className="secondary-button" disabled={saving || Boolean(deletingId)} onClick={() => beginEdit(selected)}>Edit</button><button type="button" className="text-button danger-text" disabled={saving || Boolean(deletingId)} onClick={() => remove(selected)}>{deletingId === selected.id ? 'Deleting...' : 'Delete'}</button></div>}
        </section>}
      </aside>
    </div>
    <div className="pagination"><span>{pagination.total} expense{pagination.total === 1 ? '' : 's'}</span><div><button className="secondary-button" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Previous</button><span>Page {pagination.page} of {Math.max(1, pagination.pages)}</span><button className="secondary-button" disabled={page >= pagination.pages || loading} onClick={() => setPage(page + 1)}>Next</button></div></div>
  </section>;
}
