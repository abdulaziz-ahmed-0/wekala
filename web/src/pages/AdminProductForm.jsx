import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { errorText } from '../lib/errors';
import { api, apiUpload, imageUrl } from '../api/client';
import { useLang } from '../i18n';
import { useConfig } from '../context/ConfigContext';
import AdminNav from '../components/AdminNav';
import { PhotoGridSkeleton } from '../components/Skeleton';
import { SHOPS, typesForShop } from '../data/shops';

const EMPTY = {
  name: { en: '', ar: '' },
  description: { en: '', ar: '' },
  details: { en: '', ar: '' },
  shop: 'ok-store',
  type: 'tees',
  brand: '',
  price: '',
  compareAtPrice: '',
  stock: '',
  featured: false,
};

/**
 * The product form, for a new product or an existing one.
 *
 * The fields are the same in both cases, so they are drawn from the first paint: on an
 * existing product they are held disabled and empty until its values arrive, and the
 * photo strip shows two placeholder tiles where the photos will be. Nothing in the form
 * changes size when the product lands, and nothing can be typed into a field that is
 * about to be filled from the API.
 */
export default function AdminProductForm() {
  const { id } = useParams();
  const { t } = useLang();
  const config = useConfig();
  const navigate = useNavigate();
  const editing = Boolean(id);
  const fileInput = useRef(null);

  // The API decides what it will take: a host that caps the request body caps the photo
  // too, so the form reads the limit from /config instead of assuming 5 MB.
  const accepted = config.uploads.formats;
  const maxBytes = config.uploads.maxBytes;
  const maxMb = Math.max(1, Math.round(maxBytes / (1024 * 1024)));

  const [form, setForm] = useState(EMPTY);
  const [images, setImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(editing);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setMissing(false);
    api('/admin/products?limit=100')
      .then((res) => {
        if (cancelled) return;
        const product = res.items.find((item) => item._id === id);
        if (!product) {
          setMissing(true);
          return;
        }
        setForm({
          name: { en: product.name.en, ar: product.name.ar },
          description: { en: product.description.en, ar: product.description.ar },
          details: { en: (product.details.en || []).join('\n'), ar: (product.details.ar || []).join('\n') },
          shop: product.shop,
          type: product.type,
          brand: product.brand,
          price: String(product.price),
          compareAtPrice: product.compareAtPrice ? String(product.compareAtPrice) : '',
          stock: String(product.stock),
          featured: Boolean(product.featured),
        });
        setImages(product.images && product.images.length ? product.images : [product.image].filter(Boolean));
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const types = useMemo(() => typesForShop(form.shop), [form.shop]);

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function setShop(shop) {
    const allowed = typesForShop(shop);
    setForm((current) => ({ ...current, shop, type: allowed.includes(current.type) ? current.type : allowed[0] }));
  }

  async function addPhotos(event) {
    const picked = Array.from(event.target.files || []);
    if (!picked.length) return;

    for (const file of picked) {
      if (!accepted.includes(file.type)) {
        setError(t('error.imageType'));
        if (fileInput.current) fileInput.current.value = '';
        return;
      }
      if (file.size > maxBytes) {
        setError(t('error.imageSize', { max: maxMb }));
        if (fileInput.current) fileInput.current.value = '';
        return;
      }
    }

    setError('');
    setUploading(true);
    try {
      const uploaded = [];
      for (const file of picked) {
        const result = await apiUpload('/admin/uploads', file);
        uploaded.push(result.image);
      }
      setImages((current) => [...current, ...uploaded]);
      toast.success(t('admin.photosUploaded'));
    } catch (err) {
      // The file itself was fine; the upload failed. That is not a field problem.
      toast.error(errorText(err, t));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  function movePhoto(index, direction) {
    setImages((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function removePhoto(index) {
    setImages((current) => current.filter((_, position) => position !== index));
  }

  async function submit(event) {
    event.preventDefault();
    if (!images.length) {
      setError(t('admin.noImage'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const payload = {
        name: form.name,
        description: form.description,
        details: {
          en: form.details.en.split('\n').map((line) => line.trim()).filter(Boolean),
          ar: form.details.ar.split('\n').map((line) => line.trim()).filter(Boolean),
        },
        shop: form.shop,
        type: form.type,
        brand: form.brand,
        price: Number(form.price),
        stock: Number(form.stock),
        images,
        featured: form.featured,
        ...(form.compareAtPrice ? { compareAtPrice: Number(form.compareAtPrice) } : {}),
      };

      if (editing) {
        await api(`/admin/products/${id}`, { method: 'PUT', body: payload });
        toast.success(t('admin.updated'));
      } else {
        await api('/admin/products', { method: 'POST', body: payload });
        toast.success(t('admin.created'));
        navigate('/admin/products');
      }
    } catch (err) {
      if (err.details && err.details.length) {
        setError(err.details.map((detail) => `${detail.field}: ${detail.message}`).join(' · '));
      } else {
        toast.error(errorText(err, t));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container page">
      <div className="listing-head">
        <div>
          <span className="eyebrow">{t('admin.title')}</span>
          <h1>{editing ? t('admin.editProduct') : t('admin.newProduct')}</h1>
        </div>
      </div>

      <div className="admin-layout">
        <AdminNav />
        <div className="admin-main">
          {error ? <div className="form-error">{error}</div> : null}

          {missing ? (
            <div className="empty">
              <h2>{t('admin.productMissing')}</h2>
              <p>{t('admin.productMissingBody')}</p>
              <Link className="btn" to="/admin/products">
                {t('admin.backToProducts')}
              </Link>
            </div>
          ) : (
            <form className={`panel${loading ? ' is-loading' : ''}`} onSubmit={submit} aria-busy={loading}>
              <fieldset className="form-fields" disabled={loading}>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="nameEn">{t('admin.productName')}</label>
                    <input id="nameEn" value={form.name.en} onChange={(e) => set('name', { ...form.name, en: e.target.value })} required />
                  </div>
                  <div className="field">
                    <label htmlFor="nameAr">{t('admin.productNameAr')}</label>
                    <input id="nameAr" value={form.name.ar} onChange={(e) => set('name', { ...form.name, ar: e.target.value })} required dir="rtl" />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="descEn">{t('admin.description')}</label>
                  <textarea id="descEn" value={form.description.en} onChange={(e) => set('description', { ...form.description, en: e.target.value })} required />
                </div>
                <div className="field">
                  <label htmlFor="descAr">{t('admin.descriptionAr')}</label>
                  <textarea id="descAr" value={form.description.ar} onChange={(e) => set('description', { ...form.description, ar: e.target.value })} required dir="rtl" />
                </div>

                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="shop">{t('admin.shop')}</label>
                    <select id="shop" value={form.shop} onChange={(e) => setShop(e.target.value)}>
                      {SHOPS.map((shop) => (
                        <option key={shop.slug} value={shop.slug}>
                          {t(`shop.${shop.slug}.name`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="type">{t('admin.type')}</label>
                    <select id="type" value={form.type} onChange={(e) => set('type', e.target.value)}>
                      {types.map((type) => (
                        <option key={type} value={type}>
                          {t(`type.${type}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="brand">{t('admin.brand')}</label>
                    <input id="brand" value={form.brand} onChange={(e) => set('brand', e.target.value)} required />
                  </div>
                  <div className="field">
                    <label htmlFor="price">{t('admin.price')}</label>
                    <input id="price" type="number" min="0" inputMode="decimal" value={form.price} onChange={(e) => set('price', e.target.value)} required />
                  </div>
                  <div className="field">
                    <label htmlFor="compare">{t('admin.compareAt')}</label>
                    <input id="compare" type="number" min="0" inputMode="decimal" value={form.compareAtPrice} onChange={(e) => set('compareAtPrice', e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="stock">{t('admin.stock')}</label>
                    <input id="stock" type="number" min="0" inputMode="numeric" value={form.stock} onChange={(e) => set('stock', e.target.value)} required />
                  </div>
                </div>

                <div className="field">
                  <span className="field-label">{t('admin.photos')}</span>
                  {loading ? (
                    <PhotoGridSkeleton count={2} />
                  ) : (
                    <div className="photo-grid">
                      {images.map((path, index) => (
                        <figure className={`photo-item${index === 0 ? ' is-cover' : ''}`} key={`${path}-${index}`}>
                          <img src={imageUrl(path)} alt={t('admin.previewAlt')} />
                          {index === 0 ? <figcaption>{t('admin.cover')}</figcaption> : null}
                          <div className="photo-tools">
                            <button type="button" onClick={() => movePhoto(index, -1)} disabled={index === 0} aria-label={t('admin.moveLeft')} title={t('admin.moveLeft')}>
                              ‹
                            </button>
                            <button
                              type="button"
                              onClick={() => movePhoto(index, 1)}
                              disabled={index === images.length - 1}
                              aria-label={t('admin.moveRight')}
                              title={t('admin.moveRight')}
                            >
                              ›
                            </button>
                            <button type="button" className="photo-remove" onClick={() => removePhoto(index)} aria-label={t('admin.removePhoto')} title={t('admin.removePhoto')}>
                              ×
                            </button>
                          </div>
                        </figure>
                      ))}

                      <label className="photo-add" htmlFor="photos">
                        <span aria-hidden="true">+</span>
                        <span>{uploading ? t('admin.uploadingPhotos') : t('admin.addPhotos')}</span>
                      </label>
                    </div>
                  )}
                  <input
                    ref={fileInput}
                    id="photos"
                    className="sr-only"
                    type="file"
                    accept={accepted.join(',')}
                    multiple
                    onChange={addPhotos}
                    disabled={uploading || loading}
                  />
                  <p className="form-note">{t('admin.photosHint', { max: maxMb })}</p>
                </div>

                <div className="field">
                  <label htmlFor="detailsEn">{t('product.details')} (EN)</label>
                  <textarea id="detailsEn" value={form.details.en} onChange={(e) => set('details', { ...form.details, en: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="detailsAr">{t('product.details')} (AR)</label>
                  <textarea id="detailsAr" value={form.details.ar} onChange={(e) => set('details', { ...form.details, ar: e.target.value })} dir="rtl" />
                </div>

                <label className="radio-row" style={{ marginBottom: 16 }}>
                  <input type="checkbox" checked={form.featured} onChange={(e) => set('featured', e.target.checked)} />
                  {t('admin.featured')}
                </label>

                <button className="btn" type="submit" disabled={busy || uploading || loading}>
                  {busy ? t('common.saving') : t('common.save')}
                </button>
              </fieldset>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
