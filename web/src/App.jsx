import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import Header from './components/Header';
import Footer from './components/Footer';
import { useAuth } from './context/AuthContext';
import { useTheme } from './context/ThemeContext';
import { useLang } from './i18n';

import Home from './pages/Home';
import Shop from './pages/Shop';
import Listing from './pages/Listing';
import Product from './pages/Product';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import OrderConfirmation from './pages/OrderConfirmation';
import Login from './pages/Login';
import Register from './pages/Register';
import Account from './pages/Account';
import Wishlist from './pages/Wishlist';
import Admin from './pages/Admin';
import AdminProducts from './pages/AdminProducts';
import AdminProductForm from './pages/AdminProductForm';
import AdminOrders from './pages/AdminOrders';
import NotFound from './pages/NotFound';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }, [pathname]);
  return null;
}

/**
 * The moment before a page behind a sign-in knows who is asking: the same shimmer the
 * rest of the site uses, in the shape of the heading that is about to appear, instead of
 * a stray line of text.
 */
function PageGate() {
  return (
    <div className="container page">
      <div className="page-gate" aria-busy="true">
        <span className="skeleton skeleton-text skeleton-ch-14" />
        <span className="skeleton skeleton-gate-title" />
      </div>
    </div>
  );
}

/**
 * Every toast in the shop, mounted once. Sonner's positions are physical, not logical, so
 * the side is chosen from the language here: left in Arabic, right in English. The theme
 * follows the one the visitor picked, so a dark shop gets dark toasts.
 */
function AppToaster() {
  const { lang } = useLang();
  const { theme } = useTheme();
  return (
    <Toaster
      theme={theme}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      position={lang === 'ar' ? 'top-left' : 'top-right'}
      closeButton
      richColors
    />
  );
}

function RequireAuth({ children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <PageGate />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return children;
}

function RequireAdmin({ children }) {
  const { user, ready, isAdmin } = useAuth();
  if (!ready) return <PageGate />;
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) return <NoAccess />;
  return children;
}

function NoAccess() {
  const { t } = useLang();
  return (
    <div className="container page">
      <div className="empty">
        <h1>{t('admin.title')}</h1>
        <p>{t('admin.noAccess')}</p>
        <Link className="btn btn-dark" to="/">
          {t('error.backHome')}
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <div className="app">
      <AppToaster />
      <ScrollToTop />
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/s/:shop" element={<Shop />} />
          <Route path="/s/:shop/all" element={<Listing />} />
          <Route path="/s/:shop/c/:type" element={<Listing />} />
          <Route path="/search" element={<Listing search />} />
          <Route path="/p/:slug" element={<Product />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/order/:id" element={<OrderConfirmation />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/account"
            element={
              <RequireAuth>
                <Account />
              </RequireAuth>
            }
          />
          <Route
            path="/wishlist"
            element={
              <RequireAuth>
                <Wishlist />
              </RequireAuth>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <Admin />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/products"
            element={
              <RequireAdmin>
                <AdminProducts />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/products/new"
            element={
              <RequireAdmin>
                <AdminProductForm />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/products/:id"
            element={
              <RequireAdmin>
                <AdminProductForm />
              </RequireAdmin>
            }
          />
          <Route
            path="/admin/orders"
            element={
              <RequireAdmin>
                <AdminOrders />
              </RequireAdmin>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}
