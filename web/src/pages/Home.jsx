import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, imageUrl } from '../api/client';
import { useLang } from '../i18n';
import { useCart } from '../context/CartContext';
import ProductCard from '../components/ProductCard';
import { ProductCardSkeleton } from '../components/Skeleton';
import { SHOPS } from '../data/shops';

const PLACEHOLDERS = 8;

export default function Home() {
  const { t, formatPrice } = useLang();
  const { add } = useCart();
  const [featured, setFeatured] = useState([]);
  const [latest, setLatest] = useState([]);
  const [shops, setShops] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [featuredRes, latestRes, shopsRes] = await Promise.all([
          api('/products?featured=true&limit=8&sort=popular'),
          api('/products?limit=8&sort=newest'),
          api('/shops'),
        ]);
        if (cancelled) return;
        setFeatured(featuredRes.items);
        setLatest(latestRes.items);
        setShops(shopsRes.items);
      } catch (err) {
        if (!cancelled) setError(t('error.network'));
      } finally {
        // The placeholders come down once the answer is in, so the content fades in
        // instead of snapping into place. A later refetch (a language switch) keeps
        // the page as it is rather than dropping back to placeholders.
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [t]);

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">{t('home.eyebrow')}</span>
          <h1>{t('home.title')}</h1>
          <p>{t('home.body')}</p>
          <div className="hero-actions">
            <Link className="btn" to="/s/ok-store">
              {t('home.primaryCta')}
            </Link>
            <Link className="btn btn-ghost" to="/s/trend">
              {t('home.secondaryCta')}
            </Link>
          </div>
        </div>
        <div className="hero-media">
          <img src="/img/brand/hero.jpg" alt="" />
          <span className="hero-note">
            {t('shop.ok-store.name')} · {t('shop.trend.name')}
          </span>
        </div>
      </section>

      {error ? (
        <div className="container page">
          <div className="form-error">{error}</div>
        </div>
      ) : null}

      <section className="section" id="shops">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">{t('home.shopsBody')}</span>
              <h2>{t('home.shopsTitle')}</h2>
            </div>
            <Link to="/search" className="header-link">
              {t('common.viewAll')}
            </Link>
          </div>

          <div className="shop-grid">
            {SHOPS.map((shop) => {
              const summary = shops.find((entry) => entry.slug === shop.slug);
              return (
                <article className="shop-card" data-shop={shop.slug} key={shop.slug}>
                  <Link className="shop-card-media" to={`/s/${shop.slug}`}>
                    <img src={shop.image} alt={t(`shop.${shop.slug}.name`)} loading="lazy" />
                  </Link>
                  <div className="shop-card-body">
                    <span className="eyebrow">{t(`shop.${shop.slug}.eyebrow`)}</span>
                    <h3>{t(`shop.${shop.slug}.name`)}</h3>
                    <p className="shop-card-tagline">{t(`shop.${shop.slug}.tagline`)}</p>
                    <p className="muted small">
                      {loading ? (
                        <span className="skeleton skeleton-text skeleton-w-80" />
                      ) : summary && summary.count > 0 ? (
                        `${t('shop.count', { count: summary.count })} · ${t('shop.from', { price: formatPrice(summary.minPrice) })}`
                      ) : (
                        t('common.loading')
                      )}
                    </p>
                    <Link className="btn btn-ghost btn-sm shop-card-cta" to={`/s/${shop.slug}`}>
                      {t('shop.enter')}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">{t('home.featuredBody')}</span>
              <h2>{t('home.featuredTitle')}</h2>
            </div>
          </div>
          <div className={loading ? 'product-grid' : 'product-grid reveal'} aria-busy={loading}>
            {loading
              ? Array.from({ length: PLACEHOLDERS }, (_, index) => <ProductCardSkeleton key={index} />)
              : featured.map((product) => (
                  <ProductCard key={product.slug} product={product} onAdd={add} />
                ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container editorial">
          <img src="/img/brand/editorial.jpg" alt="" loading="lazy" />
          <div className="editorial-copy">
            <span className="eyebrow">{t('home.editorialEyebrow')}</span>
            <h2>{t('home.editorialTitle')}</h2>
            <p>{t('home.editorialBody')}</p>
            <Link className="btn btn-ghost" to="/s/trend/all">
              {t('home.editorialCta')}
            </Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">{t('home.newBody')}</span>
              <h2>{t('home.newTitle')}</h2>
            </div>
          </div>
          <div className={loading ? 'product-grid' : 'product-grid reveal'} aria-busy={loading}>
            {loading
              ? Array.from({ length: PLACEHOLDERS }, (_, index) => <ProductCardSkeleton key={index} />)
              : latest.map((product) => (
                  <ProductCard key={product.slug} product={product} onAdd={add} />
                ))}
          </div>
        </div>
      </section>

      <section className="container">
        <div className="value-row">
          <div className="value">
            <h3>{t('home.valueDeliveryTitle')}</h3>
            <p>{t('home.valueDeliveryBody')}</p>
          </div>
          <div className="value">
            <h3>{t('home.valueReturnsTitle')}</h3>
            <p>{t('home.valueReturnsBody')}</p>
          </div>
          <div className="value">
            <h3>{t('home.valuePaymentTitle')}</h3>
            <p>{t('home.valuePaymentBody')}</p>
          </div>
        </div>
      </section>
    </>
  );
}
