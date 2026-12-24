import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, imageUrl } from '../api/client';
import { useLang } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import ProductCard, { Price, Stars } from '../components/ProductCard';
import { ProductDetailSkeleton } from '../components/Skeleton';
import NotFound from './NotFound';

export default function Product() {
  const { slug } = useParams();
  const { t, pick, formatDate, lang } = useLang();
  const { add } = useCart();
  const { user, toggleWishlist } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // A product that is gone (retired, or a link to a slug that never existed) is a
  // not-found page, not a failure: the API answers 404 and the page says so in the
  // shop's own words, with the way back.
  const [missing, setMissing] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [photo, setPhoto] = useState(0);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ rating: '5', body: '' });
  const [reviewError, setReviewError] = useState('');
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setMissing(false);
    setQuantity(1);
    setPhoto(0);
    setNotice('');
    api(`/products/${slug}`)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 404) setMissing(true);
        else setError(t('error.generic'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, t]);

  if (loading) return <ProductDetailSkeleton />;
  if (missing) return <NotFound title={t('error.productGoneTitle')} body={t('error.productGoneBody')} />;
  if (!data) return <div className="container page"><div className="form-error">{error || t('error.generic')}</div></div>;

  const { product, reviews, related } = data;
  const soldOut = product.stock <= 0;
  const gallery = (product.images && product.images.length ? product.images : [product.image]).filter(Boolean).map(imageUrl);
  const active = gallery[Math.min(photo, gallery.length - 1)] || '';
  const saved = user ? (user.wishlist || []).includes(String(product.id)) : false;

  async function addToCart() {
    add(product, quantity);
    setNotice(t('product.addedToCart'));
  }

  async function saveToWishlist() {
    if (!user) return;
    const nowSaved = await toggleWishlist(product.id);
    setNotice(nowSaved ? t('product.addedToWishlist') : t('product.removedFromWishlist'));
  }

  async function submitReview(event) {
    event.preventDefault();
    setPosting(true);
    setReviewError('');
    try {
      await api(`/products/${slug}/reviews`, { method: 'POST', body: { rating: Number(form.rating), body: form.body } });
      const fresh = await api(`/products/${slug}`);
      setData(fresh);
      setForm({ rating: '5', body: '' });
    } catch (err) {
      setReviewError(err.message);
    } finally {
      setPosting(false);
    }
  }

  return (
    <div className="container page reveal">
      <div className="product-detail">
        <div className="gallery">
          <div className="gallery-main">
            <img src={active} alt={pick(product.name)} />
            {gallery.length > 1 ? (
              <>
                <button
                  type="button"
                  className="gallery-arrow gallery-prev"
                  onClick={() => setPhoto((current) => (current - 1 + gallery.length) % gallery.length)}
                  aria-label={t('common.previous')}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
                </button>
                <button
                  type="button"
                  className="gallery-arrow gallery-next"
                  onClick={() => setPhoto((current) => (current + 1) % gallery.length)}
                  aria-label={t('common.next')}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
                </button>
                <span className="gallery-count">
                  {Math.min(photo, gallery.length - 1) + 1} / {gallery.length}
                </span>
              </>
            ) : null}
          </div>

          {gallery.length > 1 ? (
            <div className="gallery-thumbs" role="group" aria-label={pick(product.name)}>
              {gallery.map((src, index) => (
                <button
                  type="button"
                  key={src}
                  className={`gallery-thumb${index === Math.min(photo, gallery.length - 1) ? ' is-active' : ''}`}
                  onClick={() => setPhoto(index)}
                  aria-label={`${pick(product.name)} ${index + 1}`}
                  aria-pressed={index === Math.min(photo, gallery.length - 1)}
                >
                  <img src={src} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="product-info">
          <span className="eyebrow">
            <Link to={`/s/${product.shop}`}>{t(`shop.${product.shop}.name`)}</Link> ·{' '}
            <Link to={`/s/${product.shop}/c/${product.type}`}>{t(`type.${product.type}`)}</Link> · {product.brand}
          </span>
          <h1>{pick(product.name)}</h1>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Stars value={product.ratingAvg} count={product.ratingCount} size="md" />
            <span className="small muted">{t('product.reviewCount', { count: product.ratingCount })}</span>
          </div>

          <div className="product-price">
            <Price value={product.price} compareAt={product.compareAtPrice} />
          </div>

          <p className="product-desc">{pick(product.description)}</p>

          <div className="product-buy">
            <div className="qty">
              <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label="−">
                −
              </button>
              <input value={quantity} readOnly aria-label={t('common.quantity')} />
              <button type="button" onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))} aria-label="+">
                +
              </button>
            </div>
            <button type="button" className="btn" onClick={addToCart} disabled={soldOut}>
              {soldOut ? t('common.outOfStock') : t('common.addToCart')}
            </button>
            {user ? (
              <button type="button" className={`btn btn-ghost ${saved ? 'is-saved' : ''}`} onClick={saveToWishlist}>
                <svg viewBox="0 0 24 24" width="15" height="15" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                  <path d="M12 20s-7.5-4.4-7.5-9.3A4.2 4.2 0 0 1 12 7.8a4.2 4.2 0 0 1 7.5 2.9C19.5 15.6 12 20 12 20z" />
                </svg>
                {t('product.saveToWishlist')}
              </button>
            ) : null}
          </div>

          {notice ? <div className="form-ok">{notice}</div> : null}

          <div className="product-notes">
            <span>{soldOut ? t('common.outOfStock') : t('product.inStockCount', { count: product.stock })}</span>
            <span>{t('product.shippingNote')}</span>
            <span>{t('product.returnsNote')}</span>
          </div>

          <div className="detail-block">
            <h2>{t('product.details')}</h2>
            <ul className="detail-list">
              {((product.details && (product.details[lang] || product.details.en)) || []).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <section className="reviews" id="reviews">
        <div className="section-head">
          <div>
            <span className="eyebrow">{t('product.reviews')}</span>
            <h2>
              {product.ratingCount > 0
                ? t('product.ratingOutOfFive', { rating: product.ratingAvg })
                : t('product.noReviews')}
            </h2>
          </div>
        </div>

        {reviews.map((review) => (
          <article className="review" key={review._id}>
            <div className="review-head">
              <div>
                <strong>{review.authorName}</strong>
                <Stars value={review.rating} />
              </div>
              <time>{formatDate(review.createdAt)}</time>
            </div>
            <p>{review.body}</p>
          </article>
        ))}

        <div className="detail-block">
          <h2>{t('product.writeReview')}</h2>
          {user ? (
            <form onSubmit={submitReview} style={{ maxWidth: 560 }}>
              {reviewError ? <div className="form-error">{reviewError}</div> : null}
              <div className="field">
                <label htmlFor="rating">{t('product.yourRating')}</label>
                <select id="rating" value={form.rating} onChange={(event) => setForm((f) => ({ ...f, rating: event.target.value }))}>
                  {[5, 4, 3, 2, 1].map((value) => (
                    <option key={value} value={value}>
                      {value} / 5
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="body">{t('product.reviewBody')}</label>
                <textarea
                  id="body"
                  value={form.body}
                  placeholder={t('product.reviewPlaceholder')}
                  onChange={(event) => setForm((f) => ({ ...f, body: event.target.value }))}
                  required
                  minLength={4}
                />
              </div>
              <button className="btn" type="submit" disabled={posting}>
                {posting ? t('product.posting') : t('product.submitReview')}
              </button>
            </form>
          ) : (
            <p className="muted">
              <Link className="link-button" to="/login">
                {t('nav.signIn')}
              </Link>{' '}
              {t('product.signInToReview')}
            </p>
          )}
        </div>
      </section>

      {related.length > 0 ? (
        <section className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">{t('product.relatedTitle')}</span>
              <h2>{t(`shop.${product.shop}.name`)}</h2>
            </div>
          </div>
          <div className="product-grid">
            {related.map((item) => (
              <ProductCard key={item.slug} product={item} onAdd={add} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
