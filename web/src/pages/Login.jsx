import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLang } from '../i18n';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { t } = useLang();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(form.email.trim(), form.password);
      navigate(location.state?.from || '/account', { replace: true });
    } catch (err) {
      setError(err.status === 401 ? t('auth.invalid') : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container auth-page">
      <div className="auth-card">
        <h1>{t('auth.signInTitle')}</h1>
        <p className="muted">{t('auth.signInBody')}</p>
        {error ? <div className="form-error">{error}</div> : null}
        <form onSubmit={submit}>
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
            <label htmlFor="password">{t('auth.password')}</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              required
            />
          </div>
          <button className="btn btn-block" type="submit" disabled={busy}>
            {busy ? t('auth.working') : t('auth.signIn')}
          </button>
        </form>
        <p className="auth-alt">
          {t('auth.noAccount')}{' '}
          <Link className="link-button" to="/register">
            {t('auth.registerLink')}
          </Link>
        </p>
      </div>
    </div>
  );
}
