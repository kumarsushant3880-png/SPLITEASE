import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import GroupExpenses from '../components/GroupExpenses.jsx';
import { ArrowLeft, ArrowLeftRight, Crown, MailPlus, Pencil, UsersRound } from 'lucide-react';
import LoadingSkeleton from '../components/LoadingSkeleton.jsx';

export default function GroupDetailPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const [group, setGroup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const owner = group?.owner.id === user.id;

  const loadGroup = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await apiRequest(`/v1/groups/${groupId}`);
      setGroup(result.group); setName(result.group.name);
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, [groupId]);

  useEffect(() => { loadGroup(); }, [loadGroup]);

  async function mutate(path, options, success) {
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await apiRequest(path, options);
      if (result?.group) { setGroup(result.group); setName(result.group.name); }
      else await loadGroup();
      setNotice(success);
    } catch (requestError) { setError(requestError.message); }
    finally { setSaving(false); }
  }

  async function rename(event) { event.preventDefault(); await mutate(`/v1/groups/${groupId}`, { method: 'PATCH', body: { name } }, 'Group name updated.'); }
  async function addMember(event) {
    event.preventDefault();
    await mutate(`/v1/groups/${groupId}/members`, { method: 'POST', body: { email } }, 'Roommate added.');
    setEmail('');
  }
  async function removeMember(member) {
    if (!window.confirm(`Remove ${member.name} from this group?`)) return;
    await mutate(`/v1/groups/${groupId}/members/${member.id}`, { method: 'DELETE' }, `${member.name} was removed.`);
  }
  async function transfer(event) {
    event.preventDefault();
    await mutate(`/v1/groups/${groupId}/transfer-ownership`, { method: 'POST', body: { userId: newOwner } }, 'Ownership transferred.');
    setNewOwner('');
  }

  if (loading) return <div className="groups-page"><LoadingSkeleton rows={6} label="Loading group"/></div>;
  if (error && !group) return <section className="groups-page"><Link className="back-link" to="/groups">← All groups</Link><p className="form-error" role="alert">{error}</p></section>;
  if (!group) return null;

  return (
    <section className="groups-page">
      <Link className="back-link" to="/groups">← All groups</Link>
      <div className="page-heading group-detail-heading"><div><span className="eyebrow"><UsersRound size={14}/> Group details</span><h1>{group.name}</h1><p className="hero-copy">{group.members.length} {group.members.length === 1 ? 'member' : 'members'} in this roommate group.</p></div><span className="owner-badge"><Crown size={14}/> Owner: {group.owner.name}</span></div>
      <div className="group-shortcuts"><Link className="secondary-link" to={`/groups/${groupId}/balances`}><ArrowLeftRight size={16}/> Balances and settlements</Link></div>
      {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
      <div className="group-detail-columns">
        <section className="group-panel"><div className="panel-heading"><h2><UsersRound size={18}/> Members</h2><span>{group.members.length}</span></div>{owner && <p className="member-removal-note">Members linked to recorded expenses or repayments stay in this group so financial history remains intact.</p>}
          <div className="member-list">{group.members.map((member) => <div className="member-row" key={member.id}>
            <span className="account-avatar member-avatar">{member.name.slice(0, 1).toUpperCase()}</span><span className="member-info"><strong>{member.name}</strong><small>{member.email}</small></span>
            {member.id === group.owner.id ? <span className="role-tag">Owner</span> : owner && <button className="text-button danger-text" disabled={saving} onClick={() => removeMember(member)}>Remove</button>}
          </div>)}</div>
        </section>
        {owner && <aside className="group-actions">
          <form className="group-panel action-form" onSubmit={rename}><h2><Pencil size={17}/> Group name</h2><label className="field-label">Name<input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} required /></label><button className="primary-button" disabled={saving}>Save name</button></form>
          <form className="group-panel action-form" onSubmit={addMember}><h2><MailPlus size={17}/> Add a roommate</h2><p>They need an existing SplitEase account.</p><label className="field-label">Account email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></label><button className="primary-button" disabled={saving}>{saving ? 'Saving...' : 'Add member'}</button></form>
          {group.members.length > 1 && <form className="group-panel action-form" onSubmit={transfer}><h2>Transfer ownership</h2><label className="field-label">New owner<select value={newOwner} onChange={(event) => setNewOwner(event.target.value)} required><option value="">Choose a group member</option>{group.members.filter((member) => member.id !== group.owner.id).map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label><button className="secondary-button" disabled={saving}>Transfer ownership</button></form>}
        </aside>}
      </div>
      <GroupExpenses group={group} currentUser={user} />
    </section>
  );
}
