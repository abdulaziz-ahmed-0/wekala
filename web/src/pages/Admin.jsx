import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useLang } from '../i18n';
import AdminNav from '../components/AdminNav';
import { StatGridSkeleton, TableRowsSkeleton } from '../components/Skeleton';

/**
 * The dashboard: four numbers and four tables.
 *
 * Every heading, panel title and table head on this page is fixed copy, so they are
 * drawn from the first paint and never move. Only the values are placeholders until
 * the API answers, and the rows are drawn in the real table, so the columns keep the
 * width their own headings give them and the page keeps its height.
 */
export default function Admin() {
  const { t, pick, formatPrice, formatDate } = useLang();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const loading = !stats && !error;

  useEffect(() => {
    let cancelled = false;
    api('/admin/stats')
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = (cells) => <TableRowsSkeleton rows={3} cells={cells} />;

  return (
    <div className="container page">
      <div className="listing-head">
        <div>
          <span className="eyebrow">{t('admin.title')}</span>
          <h1>{t('admin.dashboard')}</h1>
        </div>
      </div>

      <div className="admin-layout">
        <AdminNav />
        <div className="admin-main">
          {error ? <div className="form-error">{error}</div> : null}

          {loading ? <StatGridSkeleton count={4} /> : null}

          {stats ? (
            <div className="stat-grid reveal">
              <div className="stat">
                <span>{t('admin.revenue')}</span>
                <strong>{formatPrice(stats.revenue)}</strong>
              </div>
              <div className="stat">
                <span>{t('admin.orderCount')}</span>
                <strong>{stats.orders}</strong>
              </div>
              <div className="stat">
                <span>{t('admin.customers')}</span>
                <strong>{stats.customers}</strong>
              </div>
              <div className="stat">
                <span>{t('admin.activeProducts')}</span>
                <strong>{stats.products}</strong>
              </div>
            </div>
          ) : null}

          {loading || (stats && stats.shops && stats.shops.length) ? (
            <div className="panel">
              <h2>{t('admin.shops')}</h2>
              <div className="table-wrap">
                <table className="data data-shops">
                  <thead>
                    <tr>
                      <th>{t('admin.shop')}</th>
                      <th>{t('admin.activeProducts')}</th>
                      <th>{t('admin.sold')}</th>
                    </tr>
                  </thead>
                  <tbody className={loading ? '' : 'reveal'}>
                    {loading ? rows(['skeleton-w-60', 'skeleton-ch-10', 'skeleton-ch-8']) : null}
                    {stats
                      ? stats.shops.map((entry) => (
                          <tr key={entry.slug}>
                            <td>{t(`shop.${entry.slug}.name`)}</td>
                            <td>{entry.count}</td>
                            <td>{entry.sold}</td>
                          </tr>
                        ))
                      : null}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          <div className="panel">
            <h2>{t('admin.recentOrders')}</h2>
            <div className="table-wrap">
              <table className="data data-recent">
                <thead>
                  <tr>
                    <th>{t('order.orderNumber')}</th>
                    <th>{t('admin.customer')}</th>
                    <th>{t('order.date')}</th>
                    <th>{t('order.status')}</th>
                    <th>{t('common.total')}</th>
                  </tr>
                </thead>
                <tbody className={loading ? '' : 'reveal'}>
                  {loading ? rows(['skeleton-ch-10', 'skeleton-ch-10', 'skeleton-ch-8', 'skeleton-ch-8', 'skeleton-ch-6']) : null}
                  {stats
                    ? stats.recentOrders.map((order) => (
                        <tr key={order._id}>
                          <td>
                            <Link to={`/order/${order._id}`}>{order.orderNumber}</Link>
                          </td>
                          <td>{order.user ? order.user.name : '—'}</td>
                          <td>{formatDate(order.createdAt)}</td>
                          <td>
                            <span className={`status-badge status-${order.status}`}>{t(`status.${order.status}`)}</span>
                          </td>
                          <td>{formatPrice(order.total)}</td>
                        </tr>
                      ))
                    : null}
                  {stats && stats.recentOrders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="muted">
                        {t('admin.emptyTable')}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <h2>{t('admin.lowStock')}</h2>
            <div className="table-wrap">
              <table className="data data-lowstock">
                <thead>
                  <tr>
                    <th>{t('admin.products')}</th>
                    <th>{t('admin.brand')}</th>
                    <th>{t('admin.stock')}</th>
                  </tr>
                </thead>
                <tbody className={loading ? '' : 'reveal'}>
                  {loading ? rows(['skeleton-w-60', 'skeleton-ch-8', 'skeleton-ch-3']) : null}
                  {stats
                    ? stats.lowStock.map((product) => (
                        <tr key={product._id}>
                          <td>
                            <div className="table-product">
                              <img src={product.image} alt="" />
                              <Link to={`/p/${product.slug}`}>{pick(product.name)}</Link>
                            </div>
                          </td>
                          <td>{product.brand}</td>
                          <td>{product.stock}</td>
                        </tr>
                      ))
                    : null}
                  {stats && stats.lowStock.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="muted">
                        {t('admin.emptyTable')}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <h2>{t('admin.topProducts')}</h2>
            <div className="table-wrap">
              <table className="data data-best">
                <thead>
                  <tr>
                    <th>{t('admin.products')}</th>
                    <th>{t('admin.revenue')}</th>
                    <th>{t('sort.popular')}</th>
                  </tr>
                </thead>
                <tbody className={loading ? '' : 'reveal'}>
                  {loading ? rows(['skeleton-w-60', 'skeleton-ch-8', 'skeleton-ch-3']) : null}
                  {stats
                    ? stats.topProducts.map((product) => (
                        <tr key={product._id}>
                          <td>{pick(product.name)}</td>
                          <td>{formatPrice(product.price * product.sold)}</td>
                          <td>{product.sold}</td>
                        </tr>
                      ))
                    : null}
                  {stats && stats.topProducts.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="muted">
                        {t('admin.emptyTable')}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
