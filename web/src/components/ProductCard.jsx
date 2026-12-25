import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useLang } from '../i18n';
import { imageUrl } from '../api/client';

export function Stars({ value = 0, count, size = 'sm' }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className={`stars stars-${size}`} aria-label={`${value} / 5`}>
      {[1, 2, 3, 4, 5].map((step) => (
        <svg key={step} viewBox="0 0 20 20" className={rounded >= step ? 'on' : rounded >= step - 0.5 ? 'half' : ''} aria-hidden="true">
          <path d="M10 1.8l2.5 5.1 5.6.8-4.1 4 1 5.6L10 14.7 5 17.3l1-5.6-4.1-4 5.6-.8z" />
        </svg>
      ))}
      {count !== undefined ? <span className="stars-count">({count})</span> : null}
    </span>
  );
}

export function Price({ value, compareAt }) {
  const { formatPrice } = useLang();
  return (
    <span className="price">
      <span>{formatPrice(value)}</span>
      {compareAt && compareAt > value ? <s className="price-compare">{formatPrice(compareAt)}</s> : null}
    </span>
  );
}

export function Badge({ children, tone = 'neutral' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export default function ProductCard({ product, onAdd, showShop = true }) {
  const { t, pick } = useLang();
  const soldOut = product.stock <= 0;

  // The card is the only place that adds from a grid, so the toast belongs here: every
  // grid that hands it an onAdd gets the same answer.
  function add() {
    onAdd(product);
    toast.success(t('product.addedToCart'));
  }

  return (
    <article className={`product-card ${soldOut ? 'is-sold-out' : ''}`}>
      <Link to={`/p/${product.slug}`} className="product-card-media">
        <img src={imageUrl(product.image)} alt={pick(product.name)} loading="lazy" />
        {soldOut ? <span className="card-flag">{t('common.outOfStock')}</span> : null}
        {!soldOut && product.compareAtPrice ? <span className="card-flag card-flag-accent">{t('common.from')}</span> : null}
      </Link>

      <div className="product-card-body">
        <span className="eyebrow">
          {showShop ? `${t(`shop.${product.shop}.name`)} · ` : ''}
          {product.brand} · {t(`type.${product.type}`)}
        </span>
        <h3>
          <Link to={`/p/${product.slug}`}>{pick(product.name)}</Link>
        </h3>
        <div className="product-card-meta">
          <Price value={product.price} compareAt={product.compareAtPrice} />
          {product.ratingCount > 0 ? <Stars value={product.ratingAvg} /> : null}
        </div>
        {onAdd ? (
          <button type="button" className="btn btn-ghost btn-sm product-card-add" onClick={add} disabled={soldOut}>
            {soldOut ? t('common.outOfStock') : t('common.addToCart')}
          </button>
        ) : null}
      </div>
    </article>
  );
}
