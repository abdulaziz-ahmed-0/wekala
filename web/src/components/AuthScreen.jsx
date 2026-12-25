import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLang } from '../i18n';
import { useAuth } from '../context/AuthContext';

/**
 * Both ways into an account, on one screen.
 *
 * The two routes stay as they are (/login and /register) so old links and the redirect
 * after checkout keep working; only what they draw is shared. The form checks itself as
 * it is filled in - on blur, and again before it is sent - so the visitor hears about a
 * mistyped email next to the field rather than after a round trip, and the answer from
 * the API lands on the field it belongs to.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// bcrypt stops reading at 72 bytes, so the API refuses anything longer.
const MAX_PASSWORD_BYTES = 72;
const MAX_PHONE = 30;

function passwordBytes(value) {
  return new TextEncoder().encode(value).length;
}

function EyeIcon({ off = false }) {
  return off ? (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M3 3l18 18" />
      <path d="M10.6 6.3A9.6 9.6 0 0 1 12 6.2c5 0 8.5 4.3 9.4 5.8a1 1 0 0 1 0 1c-.4.7-1.6 2.3-3.4 3.6" />
      <path d="M6.5 8.1C4.6 9.4 3.3 11 2.6 11.9a1 1 0 0 0 0 1.1C3.5 14.6 7 18.9 12 18.9c1.6 0 3-.4 4.2-1.1" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M2.6 12.4a1 1 0 0 1 0-1c.9-1.5 4.4-5.8 9.4-5.8s8.5 4.3 9.4 5.8a1 1 0 0 1 0 1c-.9 1.5-4.4 5.8-9.4 5.8s-8.5-4.3-9.4-5.8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function AuthScreen({ mode = 'signin' }) {
  const isRegister = mode === 'register';
  const { t } = useLang();
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const formRef = useRef(null);

  const fields = isRegister ? ['name', 'email', 'phone', 'password'] : ['email', 'password'];

  function check(field, value = form[field]) {
    if (field === 'name') {
      const name = value.trim();
      if (!name) return t('auth.errNameEmpty');
      if (name.length < 2) return t('auth.errName');
      if (name.length > 80) return t('auth.errNameLong');
      return '';
    }
    if (field === 'email') {
      const email = value.trim();
      if (!email) return t('auth.errEmailEmpty');
      return EMAIL.test(email) ? '' : t('auth.errEmail');
    }
    if (field === 'phone') {
      return value.trim().length > MAX_PHONE ? t('auth.errPhone') : '';
    }
    if (field === 'password') {
      if (!value) return t('auth.errPasswordEmpty');
      if (value.length < 8) return t('auth.errPassword');
      if (passwordBytes(value) > MAX_PASSWORD_BYTES) return t('auth.errPasswordLong');
      return '';
    }
    return '';
  }

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    // A field that has already been flagged clears as soon as it is right, instead of
    // keeping the message until the next blur.
    setErrors((current) => (current[field] ? { ...current, [field]: check(field, value) } : current));
  }

  function onBlur(field) {
    setErrors((current) => ({ ...current, [field]: check(field) }));
  }

  function validateAll() {
    const next = {};
    fields.forEach((field) => {
      const message = check(field);
      if (message) next[field] = message;
    });
    setErrors(next);
    return next;
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setFormError('');
    const next = validateAll();
    const firstInvalid = fields.find((field) => next[field]);
    if (firstInvalid) {
      const node = formRef.current && formRef.current.querySelector(`#auth-${firstInvalid}`);
      if (node) node.focus();
      return;
    }

    setBusy(true);
    try {
      if (isRegister) {
        await register({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          password: form.password,
        });
        toast.success(t('auth.welcome'));
        navigate('/account', { replace: true });
      } else {
        await login(form.email.trim(), form.password);
        toast.success(t('auth.signedIn'));
        navigate(location.state?.from || '/account', { replace: true });
      }
    } catch (err) {
      if (err.status === 401) {
        // The API does not say which of the two was wrong, and neither do we.
        setFormError(t('auth.invalid'));
        setErrors((current) => ({ ...current, password: t('auth.checkPassword') }));
      } else if (err.status === 409) {
        setErrors((current) => ({ ...current, email: t('auth.emailTaken') }));
      } else if (err.details && err.details.length) {
        const mapped = {};
        err.details.forEach((detail) => {
          if (!detail.field) return;
          // Prefer our own wording, in the visitor's language, for a field we know.
          mapped[detail.field] = check(detail.field) || detail.message;
        });
        if (Object.keys(mapped).length) setErrors((current) => ({ ...current, ...mapped }));
        else setFormError(err.details.map((detail) => detail.message).join(' · '));
      } else if (err.status === 0) {
        setFormError(t('error.network'));
      } else {
        setFormError(err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  function fieldProps(field) {
    return {
      id: `auth-${field}`,
      value: form[field],
      'aria-invalid': errors[field] ? 'true' : undefined,
      'aria-describedby': errors[field] ? `auth-${field}-error` : undefined,
      onChange: (event) => setField(field, event.target.value),
      onBlur: () => onBlur(field),
    };
  }

  // Called as a function, not rendered as a component: the message has to stay in the
  // same position in the tree so the screen reader announces it as it appears.
  function fieldMessage(field, hint) {
    if (errors[field]) {
      return (
        <span className="field-error" id={`auth-${field}-error`} role="alert">
          {errors[field]}
        </span>
      );
    }
    return hint ? <span className="form-note">{hint}</span> : null;
  }

  const title = isRegister ? t('auth.registerTitle') : t('auth.signInTitle');
  const lede = isRegister ? t('auth.registerBody') : t('auth.signInBody');

  return (
    <div className="container auth-page">
      <div className="auth-shell">
        <aside className="auth-aside">
          <Link className="wordmark auth-wordmark" to="/">
            <span className="wordmark-en">{t('brand.name')}</span>
            <span className="wordmark-tag">{t('brand.tagline')}</span>
          </Link>

          <p className="auth-aside-lede">{isRegister ? t('auth.asideRegister') : t('auth.asideSignIn')}</p>

          <ul className="auth-points">
            <li>{t('auth.point1')}</li>
            <li>{t('auth.point2')}</li>
            <li>{t('auth.point3')}</li>
          </ul>

          <p className="auth-aside-foot">
            <span dir="ltr">shop@wekala.store</span>
          </p>
        </aside>

        <div className="auth-card">
          <div className="auth-switch">
            <Link className={isRegister ? '' : 'is-active'} to="/login" aria-current={isRegister ? undefined : 'page'}>
              {t('auth.signIn')}
            </Link>
            <Link className={isRegister ? 'is-active' : ''} to="/register" aria-current={isRegister ? 'page' : undefined}>
              {t('auth.createAccount')}
            </Link>
          </div>

          <h1>{title}</h1>
          <p className="muted">{lede}</p>

          {formError ? (
            <div className="form-error" role="alert">
              {formError}
            </div>
          ) : null}

          <form ref={formRef} onSubmit={submit} noValidate>
            {isRegister ? (
              <div className={`field${errors.name ? ' has-error' : ''}`}>
                <label htmlFor="auth-name">{t('auth.name')}</label>
                <input type="text" autoComplete="name" {...fieldProps('name')} />
                {fieldMessage('name')}
              </div>
            ) : null}

            <div className={`field${errors.email ? ' has-error' : ''}`}>
              <label htmlFor="auth-email">{t('auth.email')}</label>
              <input type="email" autoComplete="email" dir="ltr" inputMode="email" {...fieldProps('email')} />
              {fieldMessage('email')}
            </div>

            {isRegister ? (
              <div className={`field${errors.phone ? ' has-error' : ''}`}>
                <label htmlFor="auth-phone">
                  {t('account.phone')} <span className="muted small">({t('common.optional')})</span>
                </label>
                <input type="tel" autoComplete="tel" dir="ltr" inputMode="tel" {...fieldProps('phone')} />
                {fieldMessage('phone')}
              </div>
            ) : null}

            <div className={`field${errors.password ? ' has-error' : ''}`}>
              <label htmlFor="auth-password">{t('auth.password')}</label>
              <span className="auth-input">
                <input
                  type={revealed ? 'text' : 'password'}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  {...fieldProps('password')}
                />
                <button
                  type="button"
                  className="auth-reveal"
                  onClick={() => setRevealed((current) => !current)}
                  aria-pressed={revealed}
                  aria-controls="auth-password"
                  aria-label={revealed ? t('auth.hidePassword') : t('auth.showPassword')}
                  title={revealed ? t('auth.hidePassword') : t('auth.showPassword')}
                >
                  <EyeIcon off={revealed} />
                </button>
              </span>
              {fieldMessage('password', isRegister ? t('auth.passwordHint') : null)}
            </div>

            <button type="submit" className="btn btn-block auth-submit" disabled={busy} aria-busy={busy}>
              {busy ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  {t('auth.working')}
                </>
              ) : isRegister ? (
                t('auth.createAccount')
              ) : (
                t('auth.signIn')
              )}
            </button>
          </form>

          <p className="auth-alt">
            {isRegister ? t('auth.haveAccount') : t('auth.noAccount')}{' '}
            <Link className="link-button" to={isRegister ? '/login' : '/register'}>
              {isRegister ? t('auth.signInLink') : t('auth.registerLink')}
            </Link>
          </p>

          {isRegister ? null : <p className="auth-reset">{t('auth.resetNote')}</p>}
        </div>
      </div>
    </div>
  );
}
