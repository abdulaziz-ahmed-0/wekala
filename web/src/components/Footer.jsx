import { Link } from 'react-router-dom';
import { useLang } from '../i18n';
import { SHOPS } from '../data/shops';

export default function Footer() {
  const { t } = useLang();
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <span className="wordmark-en">{t('brand.name')}</span>
          <p>{t('footer.aboutBody')}</p>
          <p className="muted small">{t('footer.madeIn')}</p>
        </div>

        <div>
          <h3 className="footer-heading">{t('footer.shops')}</h3>
          <ul className="footer-list">
            {SHOPS.map((shop) => (
              <li key={shop.slug}>
                <Link to={`/s/${shop.slug}`}>{t(`shop.${shop.slug}.name`)}</Link>
              </li>
            ))}
            <li>
              <Link to="/search">{t('nav.search')}</Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="footer-heading">{t('footer.help')}</h3>
          <ul className="footer-list">
            <li>
              <Link to="/account">{t('nav.account')}</Link>
            </li>
            <li>
              <Link to="/wishlist">{t('nav.wishlist')}</Link>
            </li>
            <li>
              <Link to="/cart">{t('nav.cart')}</Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="footer-heading">{t('footer.contact')}</h3>
          <ul className="footer-list">
            <li>shop@wekala.store</li>
            <li dir="ltr">+20 100 000 0000</li>
            <li>{t('footer.madeIn')}</li>
          </ul>
        </div>
      </div>

      <div className="container footer-bottom">
        <span>
          © {new Date().getFullYear()} {t('brand.name')}. {t('footer.rights')}
        </span>
        <span>{t('footer.delivery')}</span>
      </div>
    </footer>
  );
}
