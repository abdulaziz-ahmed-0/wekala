import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useLang } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useConfig } from '../context/ConfigContext';

const FREE_FROM = 1500;
const FLAT = 60;

export default function Checkout() {
  const { t, pick, formatPrice } = useLang();
  const { user } = useAuth();
  const { lines, subtotal, clear } = useCart();
  // Whether card payment exists is the API's answer (GET /config), never a constant here.
  const { payments } = useConfig();
  const cardAvailable = Boolean(payments && payments.card);
  const navigate = useNavigate();

  const savedAddress = (user && user.addresses && user.addresses[0]) || {};
  const [form, setForm] = useState({
    fullName: (user && user.name) || savedAddress.fullName || '',
    phone: (user && user.phone) || savedAddress.phone || '',
    street: savedAddress.street || '',
    city: savedAddress.city || 'Mansoura',
    governorate: savedAddress.governorate || 'Dakahlia',
    notes: '',
  });
  const [method, setMethod] = useState('cod');
  const [card, setCard] = useState({ cardNumber: '', cardName: '', expiry: '', cvv: '' });
  const [error, setError] = useState('');
  const [placing, setPlacing] = useState(false);
  // One key per checkout attempt: if the request is sent twice (a double click, a flaky
  // connection retrying), the API answers with the order it already created.
  const idempotencyKey = useRef('');
  function newIdempotencyKey() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return `k-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }

  // The account is restored after the first render, so fill the contact fields
  // once we know who is signed in (never overwrite what the shopper typed).
  useEffect(() => {
    if (!user) return;
    setForm((current) => ({
      ...current,
      fullName: current.fullName || user.name || '',
      phone: current.phone || user.phone || '',
    }));
  }, [user]);

  // Card can be switched off between two visits; never leave the form on a method the
  // API would refuse.
  useEffect(() => {
    if (!cardAvailable) setMethod((current) => (current === 'card' ? 'cod' : current));
  }, [cardAvailable]);

  const shipping = subtotal === 0 ? 0 : subtotal >= FREE_FROM ? 0 : FLAT;

  if (!user) {
    return (
      <div className="container page">
        <div className="empty">
          <h2>{t('checkout.signInFirst')}</h2>
          <Link className="btn" to="/login">
            {t('nav.signIn')}
          </Link>
        </div>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="container page">
        <div className="empty">
          <h2>{t('checkout.emptyCart')}</h2>
          <Link className="btn" to="/">
            {t('common.continueShopping')}
          </Link>
        </div>
      </div>
    );
  }

  async function submit(event) {
    event.preventDefault();
    if (placing) return;
    setError('');
    setPlacing(true);
    if (!idempotencyKey.current) idempotencyKey.current = newIdempotencyKey();
    try {
      const payload = {
        items: lines.map((line) => ({ productId: line.id, quantity: line.quantity })),
        shippingAddress: {
          fullName: form.fullName,
          phone: form.phone,
          street: form.street,
          city: form.city,
          governorate: form.governorate,
          notes: form.notes,
        },
        payment: cardAvailable && method === 'card' ? { method: 'card', ...card } : { method: 'cod' },
      };
      const data = await api('/orders', { method: 'POST', body: payload, headers: { 'Idempotency-Key': idempotencyKey.current } });
      idempotencyKey.current = '';
      clear();
      navigate(`/order/${data.order._id}`, { state: { fresh: true } });
    } catch (err) {
      if (err.details && err.details.length) {
        setError(err.details.map((detail) => `${detail.field}: ${detail.message}`).join(' · '));
      } else {
        setError(err.message);
      }
    } finally {
      setPlacing(false);
    }
  }

  return (
    <div className="container page">
      <div className="listing-head">
        <div>
          <span className="eyebrow">{t('nav.cart')}</span>
          <h1>{t('checkout.title')}</h1>
        </div>
      </div>

      <form className="checkout-layout" onSubmit={submit}>
        <div>
          {error ? <div className="form-error">{error}</div> : null}

          <div className="checkout-block">
            <h2>{t('checkout.addressTitle')}</h2>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="fullName">{t('checkout.fullName')}</label>
                <input id="fullName" value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} required />
              </div>
              <div className="field">
                <label htmlFor="phone">{t('checkout.phone')}</label>
                <input id="phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} required dir="ltr" />
              </div>
              <div className="field">
                <label htmlFor="street">{t('checkout.street')}</label>
                <input id="street" value={form.street} onChange={(e) => setForm((f) => ({ ...f, street: e.target.value }))} required />
              </div>
              <div className="field">
                <label htmlFor="city">{t('checkout.city')}</label>
                <input id="city" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} required />
              </div>
              <div className="field">
                <label htmlFor="governorate">{t('checkout.governorate')}</label>
                <input id="governorate" value={form.governorate} onChange={(e) => setForm((f) => ({ ...f, governorate: e.target.value }))} required />
              </div>
              <div className="field">
                <label htmlFor="notes">
                  {t('checkout.notes')} <span className="muted small">({t('common.optional')})</span>
                </label>
                <input id="notes" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
              </div>
            </div>
          </div>

          <div className="checkout-block">
            <h2>{t('checkout.paymentTitle')}</h2>
            <div className="payment-options">
              <label className={`payment-option ${method === 'cod' ? 'selected' : ''}`}>
                <input type="radio" name="payment" checked={method === 'cod'} onChange={() => setMethod('cod')} />
                <div>
                  <strong>{t('checkout.cod')}</strong>
                  <span>{t('checkout.codNote')}</span>
                </div>
              </label>
              {cardAvailable ? (
                <label className={`payment-option ${method === 'card' ? 'selected' : ''}`}>
                  <input type="radio" name="payment" checked={method === 'card'} onChange={() => setMethod('card')} />
                  <div>
                    <strong>{t('checkout.card')}</strong>
                    <span>{t('checkout.cardNote')}</span>
                  </div>
                </label>
              ) : null}
            </div>

            {cardAvailable && method === 'card' ? (
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="cardNumber">{t('checkout.cardNumber')}</label>
                  <input
                    id="cardNumber"
                    value={card.cardNumber}
                    onChange={(e) => setCard((c) => ({ ...c, cardNumber: e.target.value }))}
                    placeholder="4242 4242 4242 4242"
                    dir="ltr"
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="cardName">{t('checkout.cardName')}</label>
                  <input id="cardName" value={card.cardName} onChange={(e) => setCard((c) => ({ ...c, cardName: e.target.value }))} required />
                </div>
                <div className="field">
                  <label htmlFor="expiry">{t('checkout.expiry')}</label>
                  <input
                    id="expiry"
                    value={card.expiry}
                    onChange={(e) => setCard((c) => ({ ...c, expiry: e.target.value }))}
                    placeholder="09/29"
                    dir="ltr"
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="cvv">{t('checkout.cvv')}</label>
                  <input
                    id="cvv"
                    value={card.cvv}
                    onChange={(e) => setCard((c) => ({ ...c, cvv: e.target.value }))}
                    placeholder="123"
                    dir="ltr"
                    required
                  />
                </div>
              </div>
            ) : null}

            <p className="form-note">{cardAvailable ? t('checkout.mockNote') : t('checkout.codOnlyNote')}</p>
          </div>
        </div>

        <aside className="summary">
          <h2>{t('cart.summary')}</h2>
          {lines.map((line) => (
            <div className="summary-row" key={line.id}>
              <span>
                {pick(line.name)} × {line.quantity}
              </span>
              <span>{formatPrice(line.price * line.quantity)}</span>
            </div>
          ))}
          <div className="summary-row" style={{ borderTop: '1px solid var(--line)', marginTop: 12, paddingTop: 12 }}>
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
          <button className="btn btn-block" type="submit" disabled={placing}>
            {placing ? t('checkout.placing') : t('checkout.placeOrder')}
          </button>
        </aside>
      </form>
    </div>
  );
}
