import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useLang } from '../i18n';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { imageUrl } from '../api/client';

const FREE_FROM = 1500;
const FLAT = 60;

export default function Cart() {
  const { t, pick, formatPrice } = useLang();
  const { lines, subtotal, add, setQuantity, remove } = useCart();
  const { user, ready } = useAuth();
  const navigate = useNavigate();

  const shipping = subtotal === 0 ? 0 : subtotal >= FREE_FROM ? 0 : FLAT;

  if (lines.length === 0) {
    return (
      <div className="container page">
        <div className="empty">
          <h1>{t('cart.empty')}</h1>
          <p>{t('cart.emptyBody')}</p>
          <Link className="btn" to="/">
            {t('common.continueShopping')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container page">
      <div className="listing-head">
        <div>
          <span className="eyebrow">{t('nav.cart')}</span>
          <h1>{t('cart.title')}</h1>
        </div>
      </div>

      <div className="cart-layout">
        <div className="cart-lines">
          {lines.map((line) => (
            <div className="cart-line" key={line.id}>
              <img src={imageUrl(line.image)} alt={pick(line.name)} />
              <div>
                <h3>
                  <Link to={`/p/${line.slug}`}>{pick(line.name)}</Link>
                </h3>
                <span className="muted">{formatPrice(line.price)}</span>
                <div className="cart-line-actions">
                  <div className="qty">
                    <button type="button" onClick={() => setQuantity(line.id, line.quantity - 1)} aria-label="−">
                      −
                    </button>
                    <input value={line.quantity} readOnly aria-label={t('common.quantity')} />
                    <button type="button" onClick={() => setQuantity(line.id, line.quantity + 1)} aria-label="+">
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => {
                      remove(line.id);
                      // The cart lives in this browser, so putting the line back is the same
                      // thing the API would have done: no request, no guesswork.
                      toast.success(t('cart.removed'), {
                        duration: 5000,
                        action: { label: t('common.undo'), onClick: () => add(line, line.quantity) },
                      });
                    }}
                  >
                    {t('common.remove')}
                  </button>
                </div>
              </div>
              <div className="cart-line-total">{formatPrice(line.price * line.quantity)}</div>
            </div>
          ))}
        </div>

        <aside className="summary">
          <h2>{t('cart.summary')}</h2>
          <div className="summary-row">
            <span>{t('common.subtotal')}</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          <div className="summary-row">
            <span>{t('common.shipping')}</span>
            <span>{shipping === 0 ? t('common.free') : formatPrice(shipping)}</span>
          </div>
          <div className="summary-row total">
            <span>{t('common.total')}</span>
            <span>{formatPrice(subtotal + shipping)}</span>
          </div>
          {/* Until the session is restored we do not know whether this button says
              "checkout" or "sign in", so it holds a placeholder rather than changing
              its label under the cursor. */}
          <button
            type="button"
            className="btn btn-block"
            disabled={!ready}
            aria-busy={!ready}
            onClick={() => navigate(user ? '/checkout' : '/login')}
          >
            {ready ? (user ? t('cart.checkout') : t('nav.signIn')) : <span className="skeleton skeleton-text skeleton-ch-10" />}
          </button>
          <p className="summary-note">{t('cart.shippingNote')}</p>
        </aside>
      </div>
    </div>
  );
}
