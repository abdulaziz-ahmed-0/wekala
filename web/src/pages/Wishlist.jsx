import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from '../api/client';
import { useLang } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import ProductCard from '../components/ProductCard';
import { ProductGridSkeleton } from '../components/Skeleton';

export default function Wishlist() {
  const { t } = useLang();
  const { user, toggleWishlist } = useAuth();
  const { add } = useCart();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api('/wishlist')
      .then((data) => {
        if (!cancelled) setItems(data.items);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user.wishlist.length]);

  async function remove(product) {
    const index = items.findIndex((item) => item.id === product.id);
    await toggleWishlist(product.id);
    setItems((current) => current.filter((item) => item.id !== product.id));
    // The item goes back through the same call that took it out, so an undo is the real
    // thing on the server and not just a card drawn back onto the page.
    toast.success(t('product.removedFromWishlist'), {
      duration: 5000,
      action: {
        label: t('common.undo'),
        onClick: async () => {
          await toggleWishlist(product.id);
          setItems((current) => {
            if (current.some((item) => item.id === product.id)) return current;
            const next = [...current];
            next.splice(Math.max(0, index), 0, product);
            return next;
          });
        },
      },
    });
  }

  return (
    <div className="container page">
      <div className="listing-head">
        <div>
          <span className="eyebrow">{t('nav.wishlist')}</span>
          <h1>{t('nav.wishlist')}</h1>
        </div>
      </div>

      {loading ? <ProductGridSkeleton count={4} /> : null}

      {!loading && items.length === 0 ? (
        <div className="empty">
          <h2>{t('account.wishlistEmpty')}</h2>
          <p>{t('account.wishlistEmptyBody')}</p>
          <Link className="btn" to="/">
            {t('common.continueShopping')}
          </Link>
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="product-grid reveal">
          {items.map((product) => (
            <div key={product.id}>
              <ProductCard product={product} onAdd={add} />
              <button type="button" className="link-button small" onClick={() => remove(product)}>
                {t('common.remove')}
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
