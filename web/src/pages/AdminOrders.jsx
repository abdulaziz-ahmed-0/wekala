import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useLang } from '../i18n';
import AdminNav from '../components/AdminNav';
import { AdminCardsSkeleton, AdminOrderRowsSkeleton } from '../components/Skeleton';

const STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

/**
 * The order list.
 *
 * The table head and the panel are fixed copy, so the placeholders sit inside the real
 * table: the columns keep the width their headings give them, and the panel keeps its
 * height when the orders land.
 */
export default function AdminOrders() {
  const { t, formatPrice, formatDate } = useLang();
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const loading = !loaded && !error;

  async function load(status = '') {
    try {
      const res = await api(`/admin/orders${status ? `?status=${status}` : ''}`);
      setOrders(res.items);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function changeStatus(order, status) {
    try {
      const data = await api(`/admin/orders/${order._id}/status`, { method: 'PATCH', body: { status } });
      setOrders((current) => current.map((item) => (item._id === order._id ? data.order : item)));
      setNotice(t('admin.statusUpdated'));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="container page">
      <div className="listing-head">
        <div>
          <span className="eyebrow">{t('admin.title')}</span>
          <h1>{t('admin.orders')}</h1>
        </div>
        <label className="admin-filter">
          <span className="small muted">{t('order.status')}</span>
          <select
            className="inline"
            value={filter}
            aria-label={t('order.status')}
            onChange={(event) => {
              setFilter(event.target.value);
              load(event.target.value);
            }}
          >
            <option value="">{t('admin.allStatuses')}</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`status.${status}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="admin-layout">
        <AdminNav />
        <div className="admin-main">
          {notice ? <div className="form-ok">{notice}</div> : null}
          {error ? <div className="form-error">{error}</div> : null}

          {/* A table on a desktop, a card per order on a phone: the number, the date, the
              customer, the total, the status badge and the status picker, all reachable
              without scrolling the page sideways. */}
          <div className="panel admin-table-panel">
            <div className="table-wrap">
              <table className="data data-orders">
                <thead>
                  <tr>
                    <th>{t('order.orderNumber')}</th>
                    <th>{t('admin.customer')}</th>
                    <th>{t('order.date')}</th>
                    <th>{t('order.items')}</th>
                    <th>{t('common.total')}</th>
                    <th>{t('order.status')}</th>
                    <th>{t('admin.updateStatus')}</th>
                  </tr>
                </thead>
                <tbody className={loading ? '' : 'reveal'}>
                  {loading ? <AdminOrderRowsSkeleton rows={4} /> : null}
                  {orders.map((order) => (
                    <tr key={order._id}>
                      <td>
                        <Link to={`/order/${order._id}`}>{order.orderNumber}</Link>
                      </td>
                      <td>
                        {order.user ? order.user.name : '—'}
                        <div className="muted small">{order.user ? order.user.email : ''}</div>
                      </td>
                      <td>{formatDate(order.createdAt)}</td>
                      <td>{order.items.length}</td>
                      <td>{formatPrice(order.total)}</td>
                      <td>
                        <span className={`status-badge status-${order.status}`}>{t(`status.${order.status}`)}</span>
                      </td>
                      <td>
                        <select
                          className="inline"
                          value={order.status}
                          onChange={(event) => changeStatus(order, event.target.value)}
                          aria-label={t('admin.updateStatus')}
                        >
                          {STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {t(`status.${status}`)}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {loading ? <AdminCardsSkeleton count={4} /> : null}

          {!loading ? (
            <div className="admin-cards reveal">
              {orders.map((order) => (
                <article className="admin-card" key={order._id}>
                  <div className="admin-card-head">
                    <div className="admin-card-title">
                      <strong>{order.orderNumber}</strong>
                      <span className="muted small">
                        {formatDate(order.createdAt)} · {order.items.length} {t('order.items')}
                      </span>
                    </div>
                    <span className={`status-badge status-${order.status}`}>{t(`status.${order.status}`)}</span>
                  </div>

                  <div className="admin-card-facts">
                    <div className="is-wide">
                      <span className="admin-card-label">{t('admin.customer')}</span>
                      <span>{order.user ? order.user.name : '—'}</span>
                      <span className="muted small">{order.user ? order.user.email : ''}</span>
                    </div>
                    <div>
                      <span className="admin-card-label">{t('common.total')}</span>
                      <span>{formatPrice(order.total)}</span>
                    </div>
                  </div>

                  <div className="admin-card-actions">
                    <Link className="btn btn-ghost btn-sm" to={`/order/${order._id}`}>
                      {t('admin.viewOrder')}
                    </Link>
                    <label className="admin-card-select">
                      <span className="admin-card-label">{t('admin.updateStatus')}</span>
                      <select
                        className="inline"
                        value={order.status}
                        onChange={(event) => changeStatus(order, event.target.value)}
                        aria-label={t('admin.updateStatus')}
                      >
                        {STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {t(`status.${status}`)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </article>
              ))}
            </div>
          ) : null}

          {loaded && orders.length === 0 ? <p className="muted">{t('common.noResults')}</p> : null}
        </div>
      </div>
    </div>
  );
}
