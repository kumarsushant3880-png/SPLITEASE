import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowLeft, LockKeyhole } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthForm({ mode }) {
  const isRegister = mode === 'register';
  const { signIn, register } = useAuth();
  const navigate = useNavigate();
  const [fields, setFields] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function updateField(event) {
    setFields((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isRegister) await register({ name: fields.name.trim(), email: fields.email.trim(), password: fields.password });
      else await signIn({ email: fields.email.trim(), password: fields.password });
      navigate('/dashboard', { replace: true });
    } catch (requestError) {
      const fieldMessage = requestError.details?.[0]?.message;
      setError(fieldMessage || requestError.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
    <header className="public-header"><Link className="brand" to="/" aria-label="SplitEase home"><span className="brand-mark"><Activity size={19}/></span><span>SplitEase</span></Link><Link className="secondary-link" to="/"><ArrowLeft size={15}/> Home</Link></header>
    <section className="auth-layout">
      <div className="auth-intro">
        <span className="eyebrow"><LockKeyhole size={14}/> Your shared living workspace</span>
        <h1>{isRegister ? 'Make shared living simpler.' : 'Welcome back.'}</h1>
        <p className="hero-copy">{isRegister ? 'Create an account to get started with your roommate expense space.' : 'Sign in to continue to your SplitEase dashboard.'}</p>
      </div>
      <form className="auth-card" onSubmit={submit}>
        <div>
          <h2>{isRegister ? 'Create your account' : 'Sign in'}</h2>
          <p className="form-subtitle">{isRegister ? 'Use your name, email, and a strong password.' : 'Enter the email and password for your account.'}</p>
        </div>
        {isRegister && (
          <label className="field-label">
            Name
            <input autoComplete="name" name="name" value={fields.name} onChange={updateField} minLength={2} maxLength={60} required />
          </label>
        )}
        <label className="field-label">
          Email
          <input type="email" autoComplete="email" name="email" value={fields.email} onChange={updateField} maxLength={254} required />
        </label>
        <label className="field-label">
          Password
          <input type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} name="password" value={fields.password} onChange={updateField} minLength={isRegister ? 8 : 1} maxLength={72} required />
          {isRegister && <span className="field-hint">Use at least 8 characters.</span>}
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button" type="submit" disabled={loading}>
          {loading ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
        </button>
        <p className="switch-auth">
          {isRegister ? 'Already have an account?' : 'New to SplitEase?'}{' '}
          <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'}</Link>
        </p>
      </form>
    </section>
    </div>
  );
}
