import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { errorText } from '../lib/errors';
import { api } from '../api/client';
import { useLang } from '../i18n';
import AddressFields, { EMPTY_ADDRESS, validateAddress } from './AddressFields';
import { placeOf } from '../data/addressLocations';

// The same ceiling the API enforces; the button disappears at it instead of failing.
const MAX_ADDRESSES = 10;

function serverMessage(err, t) {
  if (err && err.details && err.details.length) return err.details.map((detail) => detail.message).join(' · ');
  return (err && err.message) || t('address.fix');
}

/**
 * The account's delivery addresses: list, add, edit, delete, and one of them is the
 * default the checkout preselects. Every change comes back from the API as the full
 * list, so the page never guesses what the server now holds.
 */
export default function AddressBook({ onChanged, defaults }) {
  const { t, lang } = useLang();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState('');
  const [confirming, setConfirming] = useState('');

  // The parent's setter is kept in a ref: a new function identity must not re-run the load.
  const onChangedRef = useRef(onChanged);
  useEffect(() => {
    onChangedRef.current = onChanged;
  }, [onChanged]);

  const apply = useCallback((next) => {
    setItems(next);
    if (onChangedRef.current) onChangedRef.current(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    api('/addresses')
      .then((data) => {
        if (!cancelled) apply(data.items);
      })
      .catch((err) => {
        if (cancelled) return;
        setItems([]);
        setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [apply]);

  function startAdd() {
    setError('');
    setConfirming('');
    setFieldErrors({});
    setForm({
      id: 'new',
      values: {
        ...EMPTY_ADDRESS,
        fullName: (defaults && defaults.fullName) || '',
        phone: (defaults && defaults.phone) || '',
        isDefault: false,
      },
    });
  }

  function startEdit(address) {
    setError('');
    setConfirming('');
    setFieldErrors({});
    setForm({
      id: address._id,
      values: {
        label: address.label || '',
        fullName: address.fullName || '',
        phone: address.phone || '',
        street: address.street || '',
        // The codes drive the pickers; the saved names are kept so an address from before
        // the lists existed still says where it is while it is being edited.
        governorateCode: address.governorateCode || '',
        cityCode: address.cityCode || '',
        city: address.city || '',
        governorate: address.governorate || '',
        notes: address.notes || '',
        isDefault: Boolean(address.isDefault),
      },
    });
  }

  function cancel() {
    setForm(null);
    setFieldErrors({});
    setError('');
  }

  function change(name, value) {
    setForm((current) => (current ? { ...current, values: { ...current.values, [name]: value } } : current));
  }

  async function save(event) {
    event.preventDefault();
    if (!form || busy) return;

    const errors = validateAddress(form.values, t);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setError(t('address.fix'));
      return;
    }

    setBusy('save');
    setError('');
    const isNew = form.id === 'new';
    try {
      const body = {
        label: form.values.label,
        fullName: form.values.fullName,
        phone: form.values.phone,
        street: form.values.street,
        governorateCode: form.values.governorateCode,
        cityCode: form.values.cityCode,
        notes: form.values.notes,
        isDefault: Boolean(form.values.isDefault),
      };
      const data = isNew
        ? await api('/addresses', { method: 'POST', body })
        : await api(`/addresses/${form.id}`, { method: 'PATCH', body });
      apply(data.items);
      setForm(null);
      setFieldErrors({});
      toast.success(isNew ? t('address.added') : t('address.updated'));
    } catch (err) {
      toast.error(serverMessage(err, t));
    } finally {
      setBusy('');
    }
  }

  async function makeDefault(id) {
    if (busy) return;
    setBusy(id);
    setError('');
    try {
      const data = await api(`/addresses/${id}/default`, { method: 'POST' });
      apply(data.items);
      toast.success(t('address.defaultSet'));
    } catch (err) {
      toast.error(serverMessage(err, t));
    } finally {
      setBusy('');
    }
  }

  async function remove(id) {
    if (busy) return;
    setBusy(id);
    setError('');
    const deleted = (items || []).find((address) => address._id === id);
    try {
      const data = await api(`/addresses/${id}`, { method: 'DELETE' });
      apply(data.items);
      setConfirming('');
      // Undo puts the same address back through POST /addresses: the API has no way to
      // un-delete, so it comes back as a new record with the same fields.
      toast.success(t('address.deleted'), {
        duration: 5000,
        action: deleted
          ? {
              label: t('common.undo'),
              onClick: async () => {
                try {
                  const back = await api('/addresses', {
                    method: 'POST',
                    body: {
                      label: deleted.label,
                      fullName: deleted.fullName,
                      phone: deleted.phone,
                      street: deleted.street,
                      governorateCode: deleted.governorateCode,
                      cityCode: deleted.cityCode,
                      notes: deleted.notes,
                      isDefault: Boolean(deleted.isDefault),
                    },
                  });
                  apply(back.items);
                } catch (err) {
                  toast.error(serverMessage(err, t));
                }
              },
            }
          : undefined,
      });
    } catch (err) {
      toast.error(serverMessage(err, t));
    } finally {
      setBusy('');
    }
  }

  const editing = (id) => form && form.id === id;

  function formCard(key) {
    return (
      <form className="address-card address-form" key={key} onSubmit={save} noValidate>
        <h3 className="address-form-title">{form.id === 'new' ? t('address.newTitle') : t('address.editTitle')}</h3>
        <AddressFields
          values={form.values}
          errors={fieldErrors}
          onChange={change}
          idPrefix={form.id === 'new' ? 'new-address' : 'edit-address'}
        />
        {form.id === 'new' || !form.values.isDefault ? (
          <label className="check-row">
            <input type="checkbox" checked={Boolean(form.values.isDefault)} onChange={(event) => change('isDefault', event.target.checked)} />
            <span>{t('address.makeDefault')}</span>
          </label>
        ) : null}
        <div className="address-form-actions">
          <button className="btn btn-sm" type="submit" disabled={busy === 'save'}>
            {busy === 'save' ? t('address.saving') : t('address.save')}
          </button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={cancel}>
            {t('address.cancel')}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="panel">
      <div className="address-book-head">
        <div>
          <h2>{t('address.title')}</h2>
          <p className="muted small">{t('address.subtitle')}</p>
        </div>
        {items && items.length > 0 && !form && items.length < MAX_ADDRESSES ? (
          <button type="button" className="btn btn-sm" onClick={startAdd}>
            {t('address.add')}
          </button>
        ) : null}
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      {items === null ? (
        <div className="address-grid" aria-busy="true">
          {[0, 1].map((index) => (
            <div className="address-card" key={index} aria-hidden="true">
              <span className="skeleton skeleton-text skeleton-w-40" />
              <span className="skeleton skeleton-text skeleton-w-80" />
              <span className="skeleton skeleton-text skeleton-w-60" />
            </div>
          ))}
        </div>
      ) : items.length === 0 && !form ? (
        <div className="empty address-empty">
          <h3>{t('address.empty')}</h3>
          <p>{t('address.emptyBody')}</p>
          <button type="button" className="btn" onClick={startAdd}>
            {t('address.add')}
          </button>
        </div>
      ) : (
        <div className="address-grid">
          {form && form.id === 'new' ? formCard('new') : null}

          {items.map((address) =>
            editing(address._id) ? (
              formCard(address._id)
            ) : (
              <article className={`address-card${address.isDefault ? ' is-default' : ''}`} key={address._id}>
                <div className="address-card-head">
                  <span className="address-card-label">{address.label || t('address.title')}</span>
                  {/* One default at a time: the slot shows the badge, or the way to become it. */}
                  {address.isDefault ? (
                    <span className="address-badge">{t('address.default')}</span>
                  ) : (
                    <button
                      type="button"
                      className="link-button address-default-link"
                      onClick={() => makeDefault(address._id)}
                      disabled={busy === address._id}
                    >
                      {t('address.setDefault')}
                    </button>
                  )}
                </div>
                <strong className="address-name">{address.fullName}</strong>
                <span className="address-line" dir="ltr">
                  {address.phone}
                </span>
                {/* dir="auto": an address typed in English reads left to right even in the
                    Arabic page, and one typed in Arabic reads right to left in English. */}
                <span className="address-line" dir="auto">
                  {address.street}
                </span>
                <span className="address-line" dir="auto">
                  {(() => {
                    const place = placeOf(address, lang);
                    return place.governorate ? `${place.city}, ${place.governorate}` : place.city;
                  })()}
                </span>
                {address.notes ? (
                  <span className="address-line address-notes" dir="auto">
                    {address.notes}
                  </span>
                ) : null}

                {confirming === address._id ? (
                  <div className="address-confirm">
                    <span>{t('address.deleteAsk')}</span>
                    <button
                      type="button"
                      className="btn btn-sm address-danger-btn"
                      onClick={() => remove(address._id)}
                      disabled={busy === address._id}
                    >
                      {t('address.deleteYes')}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirming('')}>
                      {t('address.deleteNo')}
                    </button>
                  </div>
                ) : (
                  <div className="address-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(address)}>
                      {t('address.edit')}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm address-danger" onClick={() => setConfirming(address._id)}>
                      {t('address.delete')}
                    </button>
                  </div>
                )}
              </article>
            )
          )}
        </div>
      )}

      {items && items.length >= MAX_ADDRESSES ? <p className="form-note">{t('address.limit', { count: MAX_ADDRESSES })}</p> : null}
    </div>
  );
}
