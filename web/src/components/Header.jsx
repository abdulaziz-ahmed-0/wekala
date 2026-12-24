import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useLang } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useTheme } from '../context/ThemeContext';
import { SHOPS } from '../data/shops';

function Icon({ name }) {
  const paths = {
    search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
    user: <><circle cx="12" cy="8" r="3.6" /><path d="M4.8 20c.9-3.6 3.7-5.4 7.2-5.4s6.3 1.8 7.2 5.4" /></>,
    cart: <><path d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 7z" /><path d="M9 7V5.6A3 3 0 0 1 12 3a3 3 0 0 1 3 2.6V7" /></>,
    heart: <><path d="M12 20s-7.5-4.4-7.5-9.3A4.2 4.2 0 0 1 12 7.8a4.2 4.2 0 0 1 7.5 2.9C19.5 15.6 12 20 12 20z" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
    close: <><path d="M6 6l12 12M18 6L6 18" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4" /></>,
    moon: <><path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2z" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

function currentShop(pathname) {
  const match = pathname.match(/^\/s\/([^/]+)/);
  if (!match) return null;
  return SHOPS.find((shop) => shop.slug === match[1]) || null;
}

export default function Header() {
  const { t, lang, setLang } = useLang();
  const { user, isAdmin, logout } = useAuth();
  const { count } = useCart();
  const { isDark, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);

  const shop = currentShop(location.pathname);
  const shopName = shop ? t(`shop.${shop.slug}.name`) : '';

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname !== '/search') return;
    const q = new URLSearchParams(location.search).get('q') || '';
    setTerm(q);
  }, [location.pathname, location.search]);

  function submit(event) {
    event.preventDefault();
    const value = term.trim();
    const params = new URLSearchParams();
    if (value) params.set('q', value);
    const scope = new URLSearchParams(location.search).get('shop') || (shop ? shop.slug : '');
    if (scope) params.set('shop', scope);
    const qs = params.toString();
    navigate(qs ? `/search?${qs}` : '/search');
  }

  return (
    <header className="site-header">
      <div className="announcement">
        <span>{t('nav.announcement')}</span>
      </div>

      <div className="header-main container">
        <button className="icon-button header-menu-toggle" type="button" onClick={() => setOpen((v) => !v)} aria-label={t(open ? 'nav.closeMenu' : 'nav.openMenu')}>
          <Icon name={open ? 'close' : 'menu'} />
        </button>

        <Link to="/" className="wordmark" aria-label={t('brand.name')}>
          <span className="wordmark-en">{t('brand.name')}</span>
          <span className="wordmark-tag">{t('brand.tagline')}</span>
        </Link>

        <nav className="primary-nav" aria-label={t('shop.switch')}>
          <div className="shop-switch" role="group" aria-label={t('shop.switch')}>
            {SHOPS.map((entry) => (
              <NavLink
                key={entry.slug}
                to={`/s/${entry.slug}`}
                data-accent={entry.slug}
                className={({ isActive }) => `shop-chip${isActive ? ' is-active' : ''}`}
              >
                <span className="shop-chip-dot" aria-hidden="true" />
                <span className="shop-chip-label">{t(`shop.${entry.slug}.name`)}</span>
              </NavLink>
            ))}
          </div>
          <NavLink to="/search" className={({ isActive }) => `nav-search${isActive ? ' active' : ''}`}>
            {t('nav.search')}
          </NavLink>
        </nav>

        <div className="header-actions">
          <form className="header-search" onSubmit={submit} role="search">
            <input
              type="search"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder={shop ? t('nav.searchInShop', { shop: shopName }) : t('nav.searchPlaceholder')}
              aria-label={t('nav.search')}
            />
            <button type="submit" aria-label={t('nav.search')}>
              <Icon name="search" />
            </button>
          </form>

          <div className="lang-switch" role="group" aria-label="Language">
            <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>
              EN
            </button>
            <span aria-hidden="true">/</span>
            <button type="button" className={lang === 'ar' ? 'active' : ''} onClick={() => setLang('ar')}>
              ع
            </button>
          </div>

          <button
            type="button"
            className="icon-button theme-toggle"
            onClick={toggleTheme}
            aria-label={t(isDark ? 'nav.themeToLight' : 'nav.themeToDark')}
            title={t(isDark ? 'nav.themeToLight' : 'nav.themeToDark')}
            aria-pressed={isDark}
          >
            <Icon name={isDark ? 'sun' : 'moon'} />
          </button>

          {isAdmin ? (
            <Link to="/admin" className="header-link header-admin">
              {t('nav.admin')}
            </Link>
          ) : null}

          <Link to="/wishlist" className="icon-button header-wishlist" aria-label={t('nav.wishlist')}>
            <Icon name="heart" />
          </Link>

          {user ? (
            <Link to="/account" className="icon-button header-account" aria-label={t('nav.account')}>
              <Icon name="user" />
            </Link>
          ) : (
            <Link to="/login" className="header-link">
              {t('nav.signIn')}
            </Link>
          )}

          <Link to="/cart" className="icon-button cart-link" aria-label={t('nav.cart')}>
            <Icon name="cart" />
            {count > 0 ? <span className="cart-badge">{count}</span> : null}
          </Link>
        </div>
      </div>

      {open ? (
        <div className="mobile-nav">
          <div className="shop-switch shop-switch-mobile" role="group" aria-label={t('shop.switch')}>
            {SHOPS.map((entry) => (
              <NavLink
                key={entry.slug}
                to={`/s/${entry.slug}`}
                data-accent={entry.slug}
                className={({ isActive }) => `shop-chip${isActive ? ' is-active' : ''}`}
              >
                <span className="shop-chip-dot" aria-hidden="true" />
                <span className="shop-chip-label">{t(`shop.${entry.slug}.name`)}</span>
              </NavLink>
            ))}
          </div>
          <NavLink to="/search">{t('nav.search')}</NavLink>
          {/* The header's admin link is hidden below 560px, so the menu carries it:
              without this row a signed in admin on a phone has no way into the dashboard. */}
          {isAdmin ? (
            <NavLink to="/admin" className="mobile-nav-admin">
              {t('nav.admin')}
            </NavLink>
          ) : null}
          <NavLink to="/account">{t('nav.account')}</NavLink>
          <button type="button" className="link-button" onClick={toggleTheme}>
            {t(isDark ? 'nav.themeToLight' : 'nav.themeToDark')}
          </button>
          {user ? (
            <button type="button" className="link-button" onClick={logout}>
              {t('nav.signOut')}
            </button>
          ) : (
            <NavLink to="/login">{t('nav.signIn')}</NavLink>
          )}
        </div>
      ) : null}
    </header>
  );
}
