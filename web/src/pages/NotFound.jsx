import { Link } from 'react-router-dom';
import { useLang } from '../i18n';

export default function NotFound() {
  const { t } = useLang();
  return (
    <div className="container page">
      <div className="empty">
        <h1>{t('error.notFoundTitle')}</h1>
        <p>{t('error.notFoundBody')}</p>
        <Link className="btn" to="/">
          {t('error.backHome')}
        </Link>
      </div>
    </div>
  );
}
