import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { errorText } from '../lib/errors';
import { api, imageUrl } from '../api/client';
import { useLang } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { placeOf } from '../data/addressLocations';
import { OrderPageSkeleton } from '../components/Skeleton';

export default function OrderConfirmation() {
  const { id } = useParams();
  const { t, pick, formatPrice, formatDate, lang } = useLang();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api(`/orders/${id}`)
      .then((data) => {
        if (!cancelled) setOrder(data.order);
      })
      .catch(() => {
        if (!cancelled) setError(t('order.notFound'));
      });
    return () => {
      cancelled = true;
    };
  }, [id, t]);

  async function cancelOrder() {
    if (!window.confirm(t('order.cancelConfirm'))) return;
    try {
      const data = await api(`/orders/${id}/cancel`, { method: 'POST' });
      setOrder(data.order);
      toast.success(t('order.cancelled'));
    } catch (err) {
      // A cancel that fails leaves the order page as it was: the reason belongs in a toast,
      // not in place of the order.
      toast.error(errorText(err, t));
    }
  }

  if (error) {
    return (
      <div className="container page">
        <div className="empty">
          <h1>{error}</h1>
          <Link className="btn" to="/">
            {t('error.backHome')}
          </Link>
        </div>
      </div>
    );
  }

  if (!order) return <OrderPageSkeleton />;

  const fresh = location.state && location.state.fresh;

  return (
    <div className="container page reveal">
      <div className="order-head">
        <span className="eyebrow">{t('order.orderNumber')} {order.orderNumber}</span>
        <h1>{t('order.placedTitle')}</h1>
        {fresh ? <p className="muted">{t('order.placedBody')}</p> : null}
        <div className="order-meta">
          <span>
            {t('order.orderNumber')} <strong>{order.orderNumber}</strong>
          </span>
          <span>
            {t('order.status')}{' '}
            <strong className={`status-badge status-${order.status}`}>{t(`status.${order.status}`)}</strong>
          </span>
          <span>
            {t('order.date')} <strong>{formatDate(order.createdAt)}</strong>
          </span>
          <span>
            {t('order.payment')}{' '}
            <strong>
              {order.payment.method === 'cod' ? t('checkout.cod') : t('checkout.card')} · {t(`order.${order.payment.status}`)}
            </strong>
          </span>
        </div>
      </div>

      <div className="cart-layout">
        <div>
          <div className="panel">
            <h2>{t('order.items')}</h2>
            <div className="cart-lines">
              {order.items.map((line) => (
                <div className="cart-line" key={line.slug}>
                  <img src={imageUrl(line.image)} alt={pick(line.name)} />
                  <div>
                    <h3>
                      <Link to={`/p/${line.slug}`}>{pick(line.name)}</Link>
                    </h3>
                    <span className="muted">
                      {formatPrice(line.price)} × {line.quantity}
                    </span>
                  </div>
                  <div className="cart-line-total">{formatPrice(line.lineTotal)}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <h2>{t('order.deliverTo')}</h2>
            <p className="muted">
              {order.shippingAddress.fullName}
              <br />
              {/* dir="auto": a street typed in English keeps its numbers in place on an
                  Arabic page, and one typed in Arabic reads right to left on an English one. */}
              <span dir="auto">{order.shippingAddress.street}</span>
              <br />
              {(() => {
                const place = placeOf(order.shippingAddress, lang);
                return place.governorate ? `${place.city}, ${place.governorate}` : place.city;
              })()}
              <br />
              <span dir="ltr">{order.shippingAddress.phone}</span>
            </p>
          </div>

          <div className="panel">
            <h2>{t('order.timeline')}</h2>
            <ul className="timeline">
              {order.timeline.map((entry, index) => (
                <li key={`${entry.status}-${index}`}>
                  <span>{t(`status.${entry.status}`)}</span>
                  <span className="muted small">{formatDate(entry.at)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <aside className="summary">
          <h2>{t('cart.summary')}</h2>
          <div className="summary-row">
            <span>{t('common.subtotal')}</span>
            <span>{formatPrice(order.subtotal)}</span>
          </div>
          <div className="summary-row">
            <span>{t('common.shipping')}</span>
            <span>{order.shipping === 0 ? t('common.free') : formatPrice(order.shipping)}</span>
          </div>
          <div className="summary-row total">
            <span>{t('common.total')}</span>
            <span>{formatPrice(order.total)}</span>
          </div>
          <Link className="btn btn-block" to="/account">
            {t('order.viewOrders')}
          </Link>
          {['pending', 'confirmed'].includes(order.status) ? (
            <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={cancelOrder}>
              {t('order.cancel')}
            </button>
          ) : null}
          {user && user.role === 'admin' ? (
            <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 8 }} onClick={() => navigate('/admin/orders')}>
              {t('nav.admin')}
            </button>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
