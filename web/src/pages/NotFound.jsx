import { Link } from 'react-router-dom';
import { useLang } from '../i18n';
import { SHOPS } from '../data/shops';

/**
 * What a visitor gets when the address they asked for is not here: an unknown path, a
 * product that was retired, a shop that never existed. It is a page in the shop's own
 * voice, not an error box, and it always offers a way back: the front door, the search,
 * and the two shops by name.
 *
 * A missing product passes its own wording, so the visitor reads what actually happened.
 */
export default function NotFound({ title, body }) {
  const { t } = useLang();

  return (
    <div className="container page">
      <section className="not-found">
        <div className="not-found-sheet">
          <div className="not-found-copy">
            <span className="not-found-code" aria-hidden="true">
              404
            </span>
            <h1>{title || t('error.notFoundTitle')}</h1>
            <p className="not-found-body">{body || t('error.notFoundBody')}</p>

            <div className="not-found-actions">
              <Link className="btn" to="/">
                {t('error.backHome')}
              </Link>
              <Link className="btn btn-ghost" to="/search">
                {t('nav.search')}
              </Link>
            </div>
          </div>

          <div className="not-found-shops">
            <span className="field-label">{t('error.notFoundShops')}</span>
            <ul>
              {SHOPS.map((shop) => (
                <li key={shop.slug}>
                  <Link className="not-found-shop" to={`/s/${shop.slug}`} data-shop={shop.slug}>
                    <img src={shop.image} alt="" loading="lazy" />
                    <span className="not-found-shop-text">
                      <strong>{t(`shop.${shop.slug}.name`)}</strong>
                      <em>{t(`shop.${shop.slug}.tagline`)}</em>
                    </span>
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                      <path d="M9 5l7 7-7 7" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
