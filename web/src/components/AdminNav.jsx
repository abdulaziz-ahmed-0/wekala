import { NavLink } from 'react-router-dom';
import { useLang } from '../i18n';

export default function AdminNav() {
  const { t } = useLang();
  return (
    <nav className="admin-nav" aria-label={t('admin.title')}>
      <NavLink to="/admin" end>
        {t('admin.dashboard')}
      </NavLink>
      <NavLink to="/admin/products">{t('admin.products')}</NavLink>
      <NavLink to="/admin/orders">{t('admin.orders')}</NavLink>
      <NavLink to="/admin/products/new">{t('admin.newProduct')}</NavLink>
    </nav>
  );
}
