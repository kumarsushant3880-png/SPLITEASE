import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { ArrowRight, Plus, UsersRound } from 'lucide-react';
import LoadingSkeleton from '../components/LoadingSkeleton.jsx';

export default function GroupsPage() {
  const [groups, setGroups] = useState([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest('/v1/groups');
      setGroups(result.groups);
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadGroups(); }, [loadGroups]);

  async function createGroup(event) {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await apiRequest('/v1/groups', { method: 'POST', body: { name } });
      setGroups((current) => [result.group, ...current]);
      setName(''); setNotice('Group created. You are the owner and first member.');
    } catch (requestError) { setError(requestError.message); }
    finally { setSaving(false); }
  }

  return (
    <section className="groups-page">
      <div className="page-heading">
        <div><span className="eyebrow">Roommate spaces</span><h1>Your groups</h1><p className="hero-copy">Create a flat group and invite roommates who already have SplitEase accounts.</p></div>
      </div>
      <form className="inline-create" onSubmit={createGroup}>
        <label className="field-label" htmlFor="group-name">New group name<input id="group-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} placeholder="e.g. Maple Flat" required /></label>
        <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Creating...' : <><Plus size={17}/> Create group</>}</button>
      </form>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      {loading ? <div className="group-grid" role="status">{[1,2,3].map((i)=><div className="group-card" key={i}><LoadingSkeleton rows={2} label="Loading groups"/></div>)}</div> : groups.length === 0 ? (
        <div className="groups-empty"><span className="eyebrow">A fresh start</span><h2>No groups yet</h2><p>Create your first group above. Your account will automatically become its owner and first member.</p></div>
      ) : (
        <div className="group-grid">
          {groups.map((group) => <Link className="group-card" to={`/groups/${group.id}`} key={group.id}>
            <span className="group-symbol"><UsersRound size={21}/></span>
            <span className="group-card-copy"><strong>{group.name}</strong><small>{group.members.length} {group.members.length === 1 ? 'member' : 'members'} · Owner: {group.owner.name}</small></span>
            <span className="group-arrow" aria-hidden="true"><ArrowRight size={18}/></span>
          </Link>)}
        </div>
      )}
    </section>
  );
}
