import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, queryString } from '../api/client';
import { useLang } from '../i18n';
import { useCart } from '../context/CartContext';
import ProductCard from '../components/ProductCard';
import { ProductGridSkeleton, SkeletonLine } from '../components/Skeleton';
import { SHOPS, shopMeta } from '../data/shops';
import NotFound from './NotFound';

const SORTS = ['newest', 'priceAsc', 'priceDesc', 'rating', 'popular'];
const SORT_VALUES = { newest: 'newest', priceAsc: 'price-asc', priceDesc: 'price-desc', rating: 'rating', popular: 'popular' };

export default function Listing({ search = false }) {
  const params = useParams();
  const { t } = useLang();
  const { add } = useCart();
  const [query, setQuery] = useSearchParams();
  const [data, setData] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Counts the answers, so the grid remounts when new products land and fades them in
  // without dropping the ones already on screen while the request is in flight.
  const [answers, setAnswers] = useState(0);

  const routeShop = search ? null : params.shop;
  const routeType = search ? null : params.type;
  const meta = shopMeta(routeShop);

  const term = search ? query.get('q') || '' : '';
  const scopedShop = search ? query.get('shop') || '' : routeShop;
  const scopeMeta = shopMeta(scopedShop);
  const sort = query.get('sort') || 'newest';
  const minPrice = query.get('minPrice') || '';
  const maxPrice = query.get('maxPrice') || '';
  const rating = query.get('rating') || '';
  const inStock = query.get('inStock') === 'true';
  const page = Number(query.get('page') || 1);

  const [draft, setDraft] = useState({ minPrice, maxPrice });

  useEffect(() => {
    setDraft({ minPrice, maxPrice });
  }, [minPrice, maxPrice]);

  useEffect(() => {
    // A shop that does not exist, or a type it does not carry, has nothing to ask the
    // API for: the page answers not-found below, and no request goes out to be refused.
    if (!search && (!meta || (routeType && !meta.types.includes(routeType)))) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    const request = queryString({
      shop: scopedShop || undefined,
      type: routeType || undefined,
      q: search ? term : undefined,
      sort: SORT_VALUES[sort] || 'newest',
      minPrice,
      maxPrice,
      rating,
      inStock: inStock ? 'true' : undefined,
      page,
      limit: 12,
    });
    api(`/products${request}`)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setAnswers((count) => count + 1);
        }
      })
      .catch(() => {
        if (!cancelled) setError(t('error.network'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [scopedShop, routeType, search, term, sort, minPrice, maxPrice, rating, inStock, page, t]);

  function update(next) {
    const merged = new URLSearchParams(query);
    Object.entries(next).forEach(([key, value]) => {
      if (value === '' || value === undefined || value === null) merged.delete(key);
      else merged.set(key, value);
    });
    if (!('page' in next)) merged.delete('page');
    setQuery(merged);
  }

  const shopName = scopeMeta ? t(`shop.${scopeMeta.slug}.name`) : '';

  const heading = useMemo(() => {
    if (search) return term ? `“${term}”` : t('nav.search');
    if (routeType) return t(`type.${routeType}`);
    return t(`shop.${routeShop}.name`);
  }, [search, term, routeType, routeShop, t]);

  // An unknown shop, or a type that shop does not carry (/s/ok-store/c/running), is the
  // same not-found page: there is no such shelf to show.
  if (!search && !meta) return <NotFound />;
  if (!search && routeType && !meta.types.includes(routeType)) return <NotFound />;

  return (
    <div className="container page" data-shop={routeShop || undefined}>
      <div className="listing-head">
        <div>
          <span className="eyebrow">
            {search ? (
              t('nav.search')
            ) : (
              <Link to={`/s/${routeShop}`}>{t(`shop.${routeShop}.name`)}</Link>
            )}
          </span>
          <h1>{heading}</h1>
          <p>
            {search
              ? t('listing.searchBody')
              : routeType
                ? t(`shop.${routeShop}.tagline`)
                : t(`shop.${routeShop}.tagline`)}
          </p>
        </div>

        {search ? (
          <form
            className="header-search"
            style={{ width: 280, display: 'flex' }}
            onSubmit={(event) => {
              event.preventDefault();
              update({ q: event.target.elements.q.value.trim() });
            }}
          >
            <input name="q" defaultValue={term} placeholder={t('nav.searchPlaceholder')} aria-label={t('nav.search')} />
            <button type="submit" aria-label={t('nav.search')}>
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.4">
                <circle cx="11" cy="11" r="6.5" />
                <path d="M16 16l4.5 4.5" />
              </svg>
            </button>
          </form>
        ) : null}
      </div>

      {search ? (
        <div className="scope-bar">
          <span className="small muted">{t('listing.scope')}</span>
          <div className="scope-options" role="group" aria-label={t('shop.switch')}>
            <button type="button" className={!scopedShop ? 'is-active' : ''} onClick={() => update({ shop: '' })}>
              {t('listing.allShops')}
            </button>
            {SHOPS.map((shop) => (
              <button
                key={shop.slug}
                type="button"
                className={scopedShop === shop.slug ? 'is-active' : ''}
                onClick={() => update({ shop: shop.slug })}
              >
                {t(`shop.${shop.slug}.name`)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="type-chips type-chips-inline">
          <Link className={`type-chip${!routeType ? ' is-active' : ''}`} to={`/s/${routeShop}/all`}>
            {t('listing.typeAll')}
          </Link>
          {meta.types.map((type) => (
            <Link className={`type-chip${routeType === type ? ' is-active' : ''}`} key={type} to={`/s/${routeShop}/c/${type}`}>
              {t(`type.${type}`)}
            </Link>
          ))}
        </div>
      )}

      <div className="listing">
        <aside className="filters">
          <h2>{t('common.filters')}</h2>

          <div className="filters-group">
            <h3>{t('listing.priceRange')}</h3>
            <div className="price-inputs">
              <input
                type="number"
                inputMode="numeric"
                placeholder={t('listing.minPrice')}
                value={draft.minPrice}
                onChange={(event) => setDraft((d) => ({ ...d, minPrice: event.target.value }))}
                onBlur={() => update({ minPrice: draft.minPrice })}
                aria-label={t('listing.minPrice')}
              />
              <span className="muted">—</span>
              <input
                type="number"
                inputMode="numeric"
                placeholder={t('listing.maxPrice')}
                value={draft.maxPrice}
                onChange={(event) => setDraft((d) => ({ ...d, maxPrice: event.target.value }))}
                onBlur={() => update({ maxPrice: draft.maxPrice })}
                aria-label={t('listing.maxPrice')}
              />
            </div>
          </div>

          <div className="filters-group">
            <h3>{t('listing.rating')}</h3>
            {['', '3', '4', '4.5'].map((value) => (
              <label className="radio-row" key={value || 'any'}>
                <input type="radio" name="rating" checked={rating === value} onChange={() => update({ rating: value })} />
                {value ? `${value} +` : t('listing.anyRating')}
              </label>
            ))}
          </div>

          <div className="filters-group">
            <h3>{t('common.inStock')}</h3>
            <label className="radio-row">
              <input type="checkbox" checked={inStock} onChange={(event) => update({ inStock: event.target.checked ? 'true' : '' })} />
              {t('listing.inStockOnly')}
            </label>
          </div>

          <button type="button" className="btn btn-ghost btn-sm btn-block" onClick={() => update({ minPrice: '', maxPrice: '', rating: '', inStock: '', sort: '' })}>
            {t('common.clear')}
          </button>
        </aside>

        <div>
          <div className="listing-toolbar">
            <span>
              {loading ? (
                <SkeletonLine width="skeleton-ch-10" />
              ) : data.total === 1 ? (
                t('common.resultsOne')
              ) : (
                t('common.results', { count: data.total })
              )}
              {shopName ? <span className="muted"> · {t('listing.inShop', { shop: shopName })}</span> : null}
            </span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="small muted">{t('common.sortBy')}</span>
              <select value={sort} onChange={(event) => update({ sort: event.target.value })} aria-label={t('common.sortBy')}>
                {SORTS.map((key) => (
                  <option key={key} value={key}>
                    {t(`sort.${key}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {error ? <div className="form-error">{error}</div> : null}

          {loading && data.items.length === 0 ? (
            // First visit to this listing: the grid is drawn at the size the products
            // land in, so the toolbar, the filters and the page height are already right.
            <ProductGridSkeleton className="product-grid product-grid-3" count={12} twoLineEyebrow={search} />
          ) : !loading && data.items.length === 0 ? (
            <div className="empty">
              <h2>{t('listing.emptyTitle')}</h2>
              <p>{t('common.noResultsBody')}</p>
              <button type="button" className="btn btn-ghost" onClick={() => update({ minPrice: '', maxPrice: '', rating: '', inStock: '' })}>
                {t('common.clear')}
              </button>
            </div>
          ) : (
            // A filter or a page change keeps the products that are already on screen and
            // fades the new ones in, instead of dropping the page back to placeholders.
            <div className="product-grid product-grid-3 reveal" key={answers}>
              {data.items.map((product) => (
                <ProductCard key={product.slug} product={product} onAdd={add} showShop={search} />
              ))}
            </div>
          )}

          {data.pages > 1 ? (
            <div className="pagination">
              <button type="button" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>
                {t('common.previous')}
              </button>
              <span>{t('common.page', { page: data.page, pages: data.pages })}</span>
              <button type="button" disabled={page >= data.pages} onClick={() => update({ page: page + 1 })}>
                {t('common.next')}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
