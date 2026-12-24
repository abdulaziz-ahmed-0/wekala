import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useLang } from '../i18n';
import { useCart } from '../context/CartContext';
import ProductCard from '../components/ProductCard';
import { shopMeta } from '../data/shops';
import NotFound from './NotFound';

export default function Shop() {
  const { shop: slug } = useParams();
  const { t, formatPrice } = useLang();
  const { add } = useCart();
  const meta = shopMeta(slug);

  const [summary, setSummary] = useState(null);
  const [featured, setFeatured] = useState([]);
  const [latest, setLatest] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!meta) return undefined;
    let cancelled = false;
    setError('');
    Promise.all([
      api('/shops'),
      api(`/products?shop=${slug}&featured=true&limit=4&sort=popular`),
      api(`/products?shop=${slug}&limit=8&sort=newest`),
    ])
      .then(([shops, featuredRes, latestRes]) => {
        if (cancelled) return;
        setSummary(shops.items.find((entry) => entry.slug === slug) || null);
        setFeatured(featuredRes.items);
        setLatest(latestRes.items);
      })
      .catch(() => {
        if (!cancelled) setError(t('error.network'));
      });
    return () => {
      cancelled = true;
    };
  }, [slug, meta, t]);

  if (!meta) return <NotFound />;

  const name = t(`shop.${slug}.name`);

  return (
    <div data-shop={slug}>
      <section className="shop-hero">
        <div className="shop-hero-copy">
          <span className="eyebrow">{t(`shop.${slug}.eyebrow`)}</span>
          <h1>{name}</h1>
          <p className="shop-hero-tagline">{t(`shop.${slug}.tagline`)}</p>
          <p className="shop-hero-about">{t(`shop.${slug}.about`)}</p>
          <div className="hero-actions">
            <Link className="btn" to={`/s/${slug}/all`}>
              {t('shop.allProducts')}
            </Link>
            {summary && summary.count > 0 ? (
              <span className="shop-hero-count">
                {t('shop.count', { count: summary.count })} · {t('shop.from', { price: formatPrice(summary.minPrice) })}
              </span>
            ) : null}
          </div>
        </div>
        <div className="shop-hero-media">
          <img src={meta.banner} alt="" />
        </div>
      </section>

      {error ? (
        <div className="container page">
          <div className="form-error">{error}</div>
        </div>
      ) : null}

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">{t(`shop.${slug}.eyebrow`)}</span>
              <h2>{t('shop.typesTitle')}</h2>
            </div>
            <Link to={`/s/${slug}/all`} className="header-link">
              {t('shop.allProducts')}
            </Link>
          </div>
          <div className="type-chips">
            {meta.types.map((type) => {
              const count = summary && summary.typeCounts ? summary.typeCounts[type] : undefined;
              return (
                <Link className="type-chip" key={type} to={`/s/${slug}/c/${type}`}>
                  <span>{t(`type.${type}`)}</span>
                  {count ? <em>{count}</em> : null}
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {featured.length > 0 ? (
        <section className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="eyebrow">{t(`shop.${slug}.tagline`)}</span>
                <h2>{t('home.featuredTitle')}</h2>
              </div>
            </div>
            <div className="product-grid">
              {featured.map((product) => (
                <ProductCard key={product.slug} product={product} onAdd={add} showShop={false} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">{t('home.newBody')}</span>
              <h2>{t('home.newTitle')}</h2>
            </div>
            <Link to={`/s/${slug}/all`} className="header-link">
              {t('common.viewAll')}
            </Link>
          </div>
          <div className="product-grid">
            {latest.map((product) => (
              <ProductCard key={product.slug} product={product} onAdd={add} showShop={false} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
