import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { errorText } from '../lib/errors';
import { api } from '../api/client';
import { useLang } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useConfig } from '../context/ConfigContext';
import AddressFields, { EMPTY_ADDRESS, validateAddress } from '../components/AddressFields';
import { placeOf } from '../data/addressLocations';

const FREE_FROM = 1500;
const FLAT = 60;

// The card fields are only on screen when the API says card payment is on; these are
// the same shapes the order validator checks, so a submit is refused before the request.
function validateCard(card, t) {
  const errors = {};
  const digits = String(card.cardNumber || '').replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) errors.cardNumber = t('checkout.errCardNumber');
  if (String(card.cardName || '').trim().length < 3) errors.cardName = t('checkout.errCardName');
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(String(card.expiry || '').trim())) errors.expiry = t('checkout.errExpiry');
  if (!/^\d{3,4}$/.test(String(card.cvv || '').trim())) errors.cvv = t('checkout.errCvv');
  return errors;
}

export default function Checkout() {
  const { t, pick, formatPrice, lang } = useLang();
  const { user, setAddresses } = useAuth();
  const { lines, subtotal, clear } = useCart();
  // Whether card payment exists is the API's answer (GET /config), never a constant here.
  const { payments } = useConfig();
  const cardAvailable = Boolean(payments && payments.card);
  const navigate = useNavigate();

  const savedAddresses = useMemo(() => (user && user.addresses) || [], [user]);
  // Which saved address this order goes to. Unset means "the default", so a shopper who
  // has one never has to touch the picker; 'new' shows the empty form instead.
  const [choice, setChoice] = useState(null);
  const selected = useMemo(() => {
    if (choice === 'new') return null;
    if (choice) return savedAddresses.find((address) => address._id === choice) || null;
    return savedAddresses.find((address) => address.isDefault) || savedAddresses[0] || null;
  }, [choice, savedAddresses]);

  const [form, setForm] = useState({ ...EMPTY_ADDRESS });
  const [fieldErrors, setFieldErrors] = useState({});
  const [cardErrors, setCardErrors] = useState({});
  const [saveAddress, setSaveAddress] = useState(true);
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

  function shippingAddress() {
    if (selected) {
      return {
        fullName: selected.fullName,
        phone: selected.phone,
        street: selected.street,
        governorateCode: selected.governorateCode || '',
        cityCode: selected.cityCode || '',
        // An address saved before the lists existed has no codes, and its names are the
        // only record of where it is; the order keeps them as they were.
        city: selected.city,
        governorate: selected.governorate,
        notes: selected.notes || '',
      };
    }
    return {
      fullName: form.fullName,
      phone: form.phone,
      street: form.street,
      governorateCode: form.governorateCode,
      cityCode: form.cityCode,
      notes: form.notes,
    };
  }

  async function submit(event) {
    event.preventDefault();
    if (placing) return;
    setError('');

    // A saved address was already checked when it was saved; a new one is checked here.
    const errors = selected ? {} : validateAddress(form, t);
    const cardFieldErrors = cardAvailable && method === 'card' ? validateCard(card, t) : {};
    setFieldErrors(errors);
    setCardErrors(cardFieldErrors);
    if (Object.keys(errors).length > 0 || Object.keys(cardFieldErrors).length > 0) {
      setError(t('address.fix'));
      return;
    }

    setPlacing(true);
    if (!idempotencyKey.current) idempotencyKey.current = newIdempotencyKey();
    try {
      const payload = {
        items: lines.map((line) => ({ productId: line.id, quantity: line.quantity })),
        shippingAddress: shippingAddress(),
        payment: cardAvailable && method === 'card' ? { method: 'card', ...card } : { method: 'cod' },
      };
      const data = await api('/orders', { method: 'POST', body: payload, headers: { 'Idempotency-Key': idempotencyKey.current } });
      idempotencyKey.current = '';
      clear();
      // The confirmation page is the destination; this says it out loud on the way there,
      // and stays on screen while the page under it changes.
      toast.success(t('order.placed'));

      // A new address the shopper wants to keep. The order is already placed, so a
      // failure here must not turn a successful checkout into an error.
      if (!selected && saveAddress) {
        try {
          const saved = await api('/addresses', {
            method: 'POST',
            body: { ...payload.shippingAddress, label: t('address.checkoutLabel') },
          });
          setAddresses(saved.items);
        } catch {
          // the order stands; the address can be added from the account page
        }
      }

      navigate(`/order/${data.order._id}`, { state: { fresh: true } });
    } catch (err) {
      if (err.details && err.details.length) {
        setError(err.details.map((detail) => `${detail.field}: ${detail.message}`).join(' · '));
      } else {
        // Not tied to one input: the order did not go through, and that is a toast.
        toast.error(errorText(err, t));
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

      <form className="checkout-layout" onSubmit={submit} noValidate>
        <div>
          {error ? <div className="form-error">{error}</div> : null}

          <div className="checkout-block">
            <h2>{t('checkout.addressTitle')}</h2>

            {savedAddresses.length > 0 ? (
              <>
                <p className="form-note address-picker-note">{t('checkout.addressPickerHint')}</p>
                <div className="address-picker">
                  {savedAddresses.map((address) => (
                    <label
                      className={`address-choice${selected && selected._id === address._id ? ' selected' : ''}`}
                      key={address._id}
                    >
                      <input
                        type="radio"
                        name="savedAddress"
                        checked={Boolean(selected) && selected._id === address._id}
                        onChange={() => setChoice(address._id)}
                      />
                      <span className="address-choice-body">
                        <strong>
                          {address.label || t('address.title')}
                          {address.isDefault ? <span className="address-badge">{t('address.default')}</span> : null}
                        </strong>
                        <span>
                          {address.fullName} · <span dir="ltr">{address.phone}</span>
                        </span>
                        <span dir="auto">
                          {(() => {
                            const place = placeOf(address, lang);
                            return place.governorate
                              ? `${address.street}, ${place.city}, ${place.governorate}`
                              : `${address.street}, ${place.city}`;
                          })()}
                        </span>
                      </span>
                    </label>
                  ))}
                  <label className={`address-choice${choice === 'new' ? ' selected' : ''}`}>
                    <input type="radio" name="savedAddress" checked={choice === 'new'} onChange={() => setChoice('new')} />
                    <span className="address-choice-body">
                      <strong>{t('checkout.newAddress')}</strong>
                    </span>
                  </label>
                </div>
                <Link className="form-note address-manage" to="/account">
                  {t('checkout.manageAddresses')}
                </Link>
              </>
            ) : null}

            {!selected ? (
              <>
                <AddressFields
                  values={form}
                  errors={fieldErrors}
                  onChange={(name, value) => setForm((current) => ({ ...current, [name]: value }))}
                  idPrefix="checkout"
                  showLabel={false}
                />
                <label className="check-row">
                  <input type="checkbox" checked={saveAddress} onChange={(event) => setSaveAddress(event.target.checked)} />
                  <span>{t('checkout.saveAddressToAccount')}</span>
                </label>
              </>
            ) : null}
          </div>

          <div className="checkout-block">
            <h2>{t('checkout.paymentTitle')}</h2>
            <div className="payment-options">
              <label className={`payment-option ${method === 'cod' ? ' selected' : ''}`}>
                <input type="radio" name="payment" checked={method === 'cod'} onChange={() => setMethod('cod')} />
                <div>
                  <strong>{t('checkout.cod')}</strong>
                  <span>{t('checkout.codNote')}</span>
                </div>
              </label>
              {cardAvailable ? (
                <label className={`payment-option ${method === 'card' ? ' selected' : ''}`}>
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
                <div className={`field${cardErrors.cardNumber ? ' has-error' : ''}`}>
                  <label htmlFor="cardNumber">{t('checkout.cardNumber')}</label>
                  <input
                    id="cardNumber"
                    value={card.cardNumber}
                    onChange={(e) => setCard((c) => ({ ...c, cardNumber: e.target.value }))}
                    placeholder="4242 4242 4242 4242"
                    dir="ltr"
                    aria-invalid={cardErrors.cardNumber ? 'true' : undefined}
                  />
                  {cardErrors.cardNumber ? <span className="field-error" role="alert">{cardErrors.cardNumber}</span> : null}
                </div>
                <div className={`field${cardErrors.cardName ? ' has-error' : ''}`}>
                  <label htmlFor="cardName">{t('checkout.cardName')}</label>
                  <input
                    id="cardName"
                    value={card.cardName}
                    onChange={(e) => setCard((c) => ({ ...c, cardName: e.target.value }))}
                    aria-invalid={cardErrors.cardName ? 'true' : undefined}
                  />
                  {cardErrors.cardName ? <span className="field-error" role="alert">{cardErrors.cardName}</span> : null}
                </div>
                <div className={`field${cardErrors.expiry ? ' has-error' : ''}`}>
                  <label htmlFor="expiry">{t('checkout.expiry')}</label>
                  <input
                    id="expiry"
                    value={card.expiry}
                    onChange={(e) => setCard((c) => ({ ...c, expiry: e.target.value }))}
                    placeholder="09/29"
                    dir="ltr"
                    aria-invalid={cardErrors.expiry ? 'true' : undefined}
                  />
                  {cardErrors.expiry ? <span className="field-error" role="alert">{cardErrors.expiry}</span> : null}
                </div>
                <div className={`field${cardErrors.cvv ? ' has-error' : ''}`}>
                  <label htmlFor="cvv">{t('checkout.cvv')}</label>
                  <input
                    id="cvv"
                    value={card.cvv}
                    onChange={(e) => setCard((c) => ({ ...c, cvv: e.target.value }))}
                    placeholder="123"
                    dir="ltr"
                    aria-invalid={cardErrors.cvv ? 'true' : undefined}
                  />
                  {cardErrors.cvv ? <span className="field-error" role="alert">{cardErrors.cvv}</span> : null}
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
