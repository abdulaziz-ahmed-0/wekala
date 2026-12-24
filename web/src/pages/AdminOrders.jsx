import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useLang } from '../i18n';
import AdminNav from '../components/AdminNav';

const STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

export default function AdminOrders() {
  const { t, formatPrice, formatDate } = useLang();
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function load(status = '') {
    try {
      const res = await api(`/admin/orders${status ? `?status=${status}` : ''}`);
      setOrders(res.items);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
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
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="small muted">{t('order.status')}</span>
          <select
            className="inline"
            value={filter}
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
        <div>
          {notice ? <div className="form-ok">{notice}</div> : null}
          {error ? <div className="form-error">{error}</div> : null}

          <div className="panel">
            <div className="table-wrap">
              <table className="data">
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
                <tbody>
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
            {orders.length === 0 ? <p className="muted">{t('common.noResults')}</p> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
