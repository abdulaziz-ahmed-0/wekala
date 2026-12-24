import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, imageUrl } from '../api/client';
import { useLang } from '../i18n';
import AdminNav from '../components/AdminNav';
import { AdminCardsSkeleton, ProductRowsSkeleton } from '../components/Skeleton';
import { SHOPS } from '../data/shops';

/**
 * The product list.
 *
 * The toolbar, the table head and the panel are fixed copy: they are drawn while the
 * list is still on its way, with placeholder rows inside the real table, so the columns
 * and the panel keep their size when the products land.
 */
export default function AdminProducts() {
  const { t, pick, formatPrice } = useLang();
  const [data, setData] = useState({ items: [], total: 0 });
  const [term, setTerm] = useState('');
  const [shop, setShop] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  // The first answer decides when the placeholders come down. A later search keeps the
  // rows that are already on screen instead of dropping the table back to them.
  const [loaded, setLoaded] = useState(false);
  const loading = !loaded && !error;

  async function load(query = '', shopSlug = '') {
    try {
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (shopSlug) params.set('shop', shopSlug);
      const qs = params.toString();
      const res = await api(`/admin/products${qs ? `?${qs}` : ''}`);
      setData(res);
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

  async function retire(product) {
    if (!window.confirm(t('admin.deleteConfirm'))) return;
    try {
      await api(`/admin/products/${product._id}`, { method: 'DELETE' });
      setNotice(t('admin.deleted'));
      load(term, shop);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="container page">
      <div className="listing-head">
        <div>
          <span className="eyebrow">{t('admin.title')}</span>
          <h1>{t('admin.products')}</h1>
        </div>
        <Link className="btn" to="/admin/products/new">
          {t('admin.newProduct')}
        </Link>
      </div>

      <div className="admin-layout">
        <AdminNav />
        <div className="admin-main">
          {notice ? <div className="form-ok">{notice}</div> : null}
          {error ? <div className="form-error">{error}</div> : null}

          <div className="admin-toolbar">
            <form
              className="admin-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                load(term, shop);
              }}
            >
              <input
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder={t('admin.searchProducts')}
                aria-label={t('admin.searchProducts')}
                type="search"
              />
              <button type="submit" aria-label={t('nav.search')}>
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="M16 16l4.5 4.5" />
                </svg>
              </button>
            </form>

            <select
              className="inline"
              value={shop}
              aria-label={t('admin.shop')}
              onChange={(event) => {
                setShop(event.target.value);
                load(term, event.target.value);
              }}
            >
              <option value="">{t('admin.allShops')}</option>
              {SHOPS.map((entry) => (
                <option key={entry.slug} value={entry.slug}>
                  {t(`shop.${entry.slug}.name`)}
                </option>
              ))}
            </select>
          </div>

          {/* A table on a desktop, a card per product on a phone: the same record, the
              same two actions, nothing off the side of the screen. */}
          <div className="panel admin-table-panel">
            <div className="table-wrap">
              <table className="data data-products">
                <thead>
                  <tr>
                    <th>{t('admin.products')}</th>
                    <th>{t('admin.shop')}</th>
                    <th>{t('admin.type')}</th>
                    <th>{t('admin.price')}</th>
                    <th>{t('admin.stock')}</th>
                    <th>{t('admin.featured')}</th>
                    <th>
                      <span className="sr-only">{t('common.edit')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className={loading ? '' : 'reveal'}>
                  {loading ? <ProductRowsSkeleton rows={8} /> : null}
                  {data.items.map((product) => (
                    <tr key={product._id}>
                      <td>
                        <div className="table-product">
                          <img src={imageUrl(product.image)} alt="" />
                          <div>
                            <div>{pick(product.name)}</div>
                            <span className="muted small">{product.slug}</span>
                          </div>
                        </div>
                      </td>
                      <td>{t(`shop.${product.shop}.name`)}</td>
                      <td>{t(`type.${product.type}`)}</td>
                      <td>{formatPrice(product.price)}</td>
                      <td>{product.stock}</td>
                      <td>{product.featured ? t('common.yes') : t('common.no')}</td>
                      <td>
                        <div className="table-actions">
                          <Link className="btn btn-ghost btn-sm" to={`/admin/products/${product._id}`}>
                            {t('common.edit')}
                          </Link>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => retire(product)}>
                            {t('common.delete')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {loading ? <AdminCardsSkeleton count={5} /> : null}

          {!loading ? (
            <div className="admin-cards reveal">
              {data.items.map((product) => (
                <article className="admin-card" key={product._id}>
                  <div className="admin-card-head">
                    <img src={imageUrl(product.image)} alt="" />
                    <div className="admin-card-title">
                      <strong>{pick(product.name)}</strong>
                      <span className="muted small">{product.slug}</span>
                    </div>
                  </div>

                  <div className="admin-card-facts">
                    <div>
                      <span className="admin-card-label">{t('admin.shop')}</span>
                      <span>{t(`shop.${product.shop}.name`)}</span>
                    </div>
                    <div>
                      <span className="admin-card-label">{t('admin.type')}</span>
                      <span>{t(`type.${product.type}`)}</span>
                    </div>
                    <div>
                      <span className="admin-card-label">{t('admin.price')}</span>
                      <span>{formatPrice(product.price)}</span>
                    </div>
                    <div>
                      <span className="admin-card-label">{t('admin.stock')}</span>
                      <span>{product.stock}</span>
                    </div>
                    <div>
                      <span className="admin-card-label">{t('admin.featuredShort')}</span>
                      <span>{product.featured ? t('common.yes') : t('common.no')}</span>
                    </div>
                  </div>

                  <div className="admin-card-actions">
                    <Link className="btn btn-ghost btn-sm" to={`/admin/products/${product._id}`}>
                      {t('common.edit')}
                    </Link>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => retire(product)}>
                      {t('common.delete')}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : null}

          {loaded && data.items.length === 0 ? <p className="muted">{t('common.noResults')}</p> : null}
        </div>
      </div>
    </div>
  );
}
