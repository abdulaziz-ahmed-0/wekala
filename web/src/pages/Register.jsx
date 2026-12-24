import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLang } from '../i18n';
import { useAuth } from '../context/AuthContext';

export default function Register() {
  const { t } = useLang();
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await register({ ...form, email: form.email.trim() });
      navigate('/account', { replace: true });
    } catch (err) {
      if (err.details && err.details.length) {
        setError(err.details.map((detail) => detail.message).join(' · '));
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container auth-page">
      <div className="auth-card">
        <h1>{t('auth.registerTitle')}</h1>
        <p className="muted">{t('auth.registerBody')}</p>
        {error ? <div className="form-error">{error}</div> : null}
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="name">{t('auth.name')}</label>
            <input id="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required minLength={2} />
          </div>
          <div className="field">
            <label htmlFor="email">{t('auth.email')}</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              required
              dir="ltr"
            />
          </div>
          <div className="field">
            <label htmlFor="phone">
              {t('account.phone')} <span className="muted small">({t('common.optional')})</span>
            </label>
            <input id="phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} dir="ltr" />
          </div>
          <div className="field">
            <label htmlFor="password">{t('auth.password')}</label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              required
              minLength={8}
            />
            <span className="form-note">{t('auth.passwordHint')}</span>
          </div>
          <button className="btn btn-block" type="submit" disabled={busy}>
            {busy ? t('auth.working') : t('auth.createAccount')}
          </button>
        </form>
        <p className="auth-alt">
          {t('auth.haveAccount')}{' '}
          <Link className="link-button" to="/login">
            {t('auth.signInLink')}
          </Link>
        </p>
      </div>
    </div>
  );
}
