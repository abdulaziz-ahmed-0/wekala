import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useLang } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { OrderRowsSkeleton } from '../components/Skeleton';
import AddressBook from '../components/AddressBook';

export default function Account() {
  const { t, formatDate, formatPrice } = useLang();
  const { user, logout, updateProfile, setAddresses, isAdmin } = useAuth();
  const [tab, setTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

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
        </div>
      ) : null}
    </div>
  );
}
