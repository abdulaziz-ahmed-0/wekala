import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useLang } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { OrderRowsSkeleton } from '../components/Skeleton';
import AddressBook from '../components/AddressBook';

// The API's own password limits, so the form refuses here what it would refuse there.
const MIN_PASSWORD_CHARS = 8;
const MAX_PASSWORD_BYTES = 72;

function passwordChars(value) {
  // The server counts characters, not UTF-16 units, so one emoji is one character.
  return Array.from(value).length;
}

function passwordBytes(value) {
  return new TextEncoder().encode(value).length;
}

export default function Account() {
  const { t, formatDate, formatPrice } = useLang();
  const { user, logout, updateProfile, changePassword, setAddresses, isAdmin } = useAuth();
  const [tab, setTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordNotice, setPasswordNotice] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const currentPasswordRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    api('/orders')
      .then((data) => {
        if (!cancelled) setOrders(data.items);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setOrdersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await updateProfile(form);
      setNotice(t('account.saved'));
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  // Folded away by default: the password form opens from a button, and closing it puts the
  // fields back to empty so nothing is left half typed in a panel the visitor walked away from.
  useEffect(() => {
    if (passwordOpen) currentPasswordRef.current?.focus();
  }, [passwordOpen]);

  function openPassword() {
    setPasswordError('');
    setPasswordOpen(true);
  }

  function closePassword() {
    setPasswordOpen(false);
    setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setPasswordErrors({});
    setPasswordError('');
  }

  // The same checks the API runs, in the same order, so a password it would refuse is
  // caught here instead of coming back as a 422 the visitor could have been spared.
  function checkPasswordField(field, values = password) {
    if (field === 'currentPassword') {
      return values.currentPassword ? '' : t('account.errCurrentPasswordEmpty');
    }
    if (field === 'newPassword') {
      if (!values.newPassword) return t('account.errNewPasswordEmpty');
      if (passwordChars(values.newPassword) < MIN_PASSWORD_CHARS) return t('account.errNewPasswordShort');
      if (passwordBytes(values.newPassword) > MAX_PASSWORD_BYTES) return t('account.errNewPasswordLong');
      return '';
    }
    if (field === 'confirmPassword') {
      if (!values.confirmPassword) return t('account.errConfirmEmpty');
      if (values.confirmPassword !== values.newPassword) return t('account.errConfirmMismatch');
      return '';
    }
    return '';
  }

  function setPasswordField(field, value) {
    const next = { ...password, [field]: value };
    setPassword(next);
    setPasswordNotice('');
    setPasswordError('');
    setPasswordErrors((current) => {
      const cleared = { ...current };
      // A field that is already flagged clears the moment it is right.
      if (cleared[field]) cleared[field] = checkPasswordField(field, next);
      // The confirmation is about the new password, so it follows it too.
      if (field === 'newPassword' && cleared.confirmPassword) {
        cleared.confirmPassword = checkPasswordField('confirmPassword', next);
      }
      return cleared;
    });
  }

  async function savePassword(event) {
    event.preventDefault();
    if (passwordBusy) return;
    setPasswordNotice('');
    setPasswordError('');

    const errors = {};
    ['currentPassword', 'newPassword', 'confirmPassword'].forEach((field) => {
      const message = checkPasswordField(field);
      if (message) errors[field] = message;
    });
    setPasswordErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setPasswordBusy(true);
    try {
      await changePassword(password.currentPassword, password.newPassword);
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordErrors({});
      setPasswordOpen(false);
      setPasswordNotice(t('account.passwordChanged'));
    } catch (err) {
      if (err.status === 422 && err.details && err.details.length) {
        const mapped = {};
        err.details.forEach((detail) => {
          if (!detail.field) return;
          // Our own wording, in the visitor's language, for a field we know.
          mapped[detail.field] = checkPasswordField(detail.field) || detail.message;
        });
        if (Object.keys(mapped).length) setPasswordErrors(mapped);
        else setPasswordError(err.details.map((detail) => detail.message).join(' · '));
      } else if (err.status === 400) {
        // The only 400 this route answers: the current password was wrong.
        setPasswordErrors({ currentPassword: t('account.errCurrentWrong') });
      } else if (err.status === 0) {
        setPasswordError(t('error.network'));
      } else {
        setPasswordError(err.message);
      }
    } finally {
      setPasswordBusy(false);
    }
  }

  if (!user) return null;

  return (
    <div className="container page">
      <div className="listing-head">
        <div>
          <span className="eyebrow">{t('account.memberSince', { date: formatDate(user.createdAt) })}</span>
          <h1>{t('account.title')}</h1>
        </div>
        <div className="account-actions">
          {/* On a phone the header hides the admin link, so the account carries it too. */}
          {isAdmin ? (
            <Link className="btn btn-accent btn-sm" to="/admin">
              {t('nav.admin')}
            </Link>
          ) : null}
          <button type="button" className="btn btn-ghost" onClick={logout}>
            {t('account.signOut')}
          </button>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>
          {t('account.orders')}
        </button>
        <button type="button" className={tab === 'addresses' ? 'active' : ''} onClick={() => setTab('addresses')}>
          {t('account.savedAddresses')}
        </button>
        <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => setTab('profile')}>
          {t('account.profile')}
        </button>
      </div>

      {tab === 'orders' ? (
        ordersLoading ? (
          <OrderRowsSkeleton count={3} />
        ) : orders.length === 0 ? (
          <div className="empty">
            <h2>{t('account.noOrders')}</h2>
            <p>{t('account.noOrdersBody')}</p>
            <Link className="btn" to="/">
              {t('common.continueShopping')}
            </Link>
          </div>
        ) : (
          <div className="order-list reveal">
            {orders.map((order) => (
              <div className="order-row" key={order._id}>
                <div>
                  <h3>{order.orderNumber}</h3>
                  <span className="muted small">
                    {formatDate(order.createdAt)} · {order.items.length} {t('order.items')}
                  </span>
                </div>
                <span className={`status-badge status-${order.status}`}>{t(`status.${order.status}`)}</span>
                <strong>{formatPrice(order.total)}</strong>
                <Link className="btn btn-ghost btn-sm" to={`/order/${order._id}`}>
                  {t('common.viewAll')}
                </Link>
              </div>
            ))}
          </div>
        )
      ) : null}

      {tab === 'addresses' ? (
        <AddressBook
          onChanged={setAddresses}
          defaults={{ fullName: user.name, phone: user.phone }}
        />
      ) : null}

      {tab === 'profile' ? (
        <div className="panel" style={{ maxWidth: 520 }}>
          {notice ? <div className="form-ok">{notice}</div> : null}
          <form onSubmit={saveProfile}>
            <div className="field">
              <label htmlFor="name">{t('account.name')}</label>
              <input id="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="field">
              <label htmlFor="email">{t('account.email')}</label>
              <input id="email" value={user.email} readOnly dir="ltr" />
            </div>
            <div className="field">
              <label htmlFor="phone">{t('account.phone')}</label>
              <input id="phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} dir="ltr" />
            </div>
            <button className="btn" type="submit" disabled={busy}>
              {busy ? t('common.saving') : t('account.saveProfile')}
            </button>
          </form>

          {/* The password form stays folded under the profile: it is not part of looking at
              your details, and the message from the last change stays in view here after the
              form closes again. */}
          {passwordNotice ? (
            <div className="form-ok" role="status" style={{ marginTop: 'var(--space-4)' }}>
              {passwordNotice}
            </div>
          ) : null}
          <button
            id="change-password-toggle"
            type="button"
            className="btn btn-ghost"
            onClick={passwordOpen ? closePassword : openPassword}
            aria-expanded={passwordOpen}
            aria-controls="password-panel"
            style={{ marginTop: 'var(--space-4)' }}
          >
            {t('account.changePassword')}
          </button>
        </div>
      ) : null}

      {/* Kept in the document and hidden rather than left out, so the button's aria-controls
          always points at a real element and the fields cannot be reached while folded. */}
      {tab === 'profile' ? (
        <div className="panel" id="password-panel" hidden={!passwordOpen} style={{ maxWidth: 520 }}>
          <h2>{t('account.passwordTitle')}</h2>
          {passwordError ? (
            <div className="form-error" role="alert">
              {passwordError}
            </div>
          ) : null}
          <form onSubmit={savePassword} noValidate>
            <div className={`field${passwordErrors.currentPassword ? ' has-error' : ''}`}>
              <label htmlFor="currentPassword">{t('account.currentPassword')}</label>
              <input
                ref={currentPasswordRef}
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                value={password.currentPassword}
                onChange={(e) => setPasswordField('currentPassword', e.target.value)}
                aria-invalid={passwordErrors.currentPassword ? 'true' : undefined}
                aria-describedby={passwordErrors.currentPassword ? 'currentPassword-error' : undefined}
              />
              {passwordErrors.currentPassword ? (
                <span className="field-error" id="currentPassword-error" role="alert">
                  {passwordErrors.currentPassword}
                </span>
              ) : null}
            </div>
            <div className={`field${passwordErrors.newPassword ? ' has-error' : ''}`}>
              <label htmlFor="newPassword">{t('account.newPassword')}</label>
              <input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                value={password.newPassword}
                onChange={(e) => setPasswordField('newPassword', e.target.value)}
                aria-invalid={passwordErrors.newPassword ? 'true' : undefined}
                aria-describedby={passwordErrors.newPassword ? 'newPassword-error' : undefined}
              />
              {passwordErrors.newPassword ? (
                <span className="field-error" id="newPassword-error" role="alert">
                  {passwordErrors.newPassword}
                </span>
              ) : (
                <span className="form-note">{t('account.passwordHint')}</span>
              )}
            </div>
            <div className={`field${passwordErrors.confirmPassword ? ' has-error' : ''}`}>
              <label htmlFor="confirmPassword">{t('account.confirmPassword')}</label>
              <input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={password.confirmPassword}
                onChange={(e) => setPasswordField('confirmPassword', e.target.value)}
                aria-invalid={passwordErrors.confirmPassword ? 'true' : undefined}
                aria-describedby={passwordErrors.confirmPassword ? 'confirmPassword-error' : undefined}
              />
              {passwordErrors.confirmPassword ? (
                <span className="field-error" id="confirmPassword-error" role="alert">
                  {passwordErrors.confirmPassword}
                </span>
              ) : null}
            </div>
            <p className="form-note">{t('account.passwordNote')}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
              <button className="btn" type="submit" disabled={passwordBusy} aria-busy={passwordBusy}>
                {passwordBusy ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    {t('account.changingPassword')}
                  </>
                ) : (
                  t('account.changePassword')
                )}
              </button>
              <button className="btn btn-ghost" type="button" onClick={closePassword}>
                {t('common.cancel')}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
