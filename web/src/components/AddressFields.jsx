import { useMemo } from 'react';
import { useLang } from '../i18n';
import { citiesOf, governoratesBy, isCityOf } from '../data/addressLocations';

/** A blank address: the shape the account form and the checkout form both start from. */
export const EMPTY_ADDRESS = {
  label: '',
  fullName: '',
  phone: '',
  street: '',
  // The governorate and the city are picked from the lists by code, never typed.
  governorateCode: '',
  cityCode: '',
  notes: '',
};

// Digits, spaces, dashes and a leading plus: 01012345678 and +20 101 234 5678 both pass.
// The API checks the same pattern, so a number accepted here is one it accepts too.
const PHONE_PATTERN = /^\+?[0-9][0-9\s-]{6,19}$/;

/** The API's address rules, checked here first so each message lands under its own field. */
export function validateAddress(values, t) {
  const errors = {};
  const value = (key) => String(values[key] || '').trim();

  if (value('label').length > 30) errors.label = t('address.errLabel');
  if (value('fullName').length < 3) errors.fullName = t('address.errFullName');
  else if (value('fullName').length > 80) errors.fullName = t('address.errFullNameLong');
  if (!PHONE_PATTERN.test(value('phone'))) errors.phone = t('address.errPhone');
  if (value('street').length < 5) errors.street = t('address.errStreet');
  // Governorate first, then a city that belongs to it: the same order the API checks.
  if (!value('governorateCode')) errors.governorateCode = t('address.errGovernorate');
  else if (!value('cityCode')) errors.cityCode = t('address.errCity');
  else if (!isCityOf(value('governorateCode'), value('cityCode'))) errors.cityCode = t('address.errCityMismatch');
  if (value('notes').length > 200) errors.notes = t('address.errNotes');

  return errors;
}

const TEXT_FIELDS = [
  { kind: 'text', name: 'label', labelKey: 'address.label', maxLength: 30, autoComplete: 'off', optional: true, onlyWithLabel: true },
  { kind: 'text', name: 'fullName', labelKey: 'address.fullName', maxLength: 80, autoComplete: 'name' },
  { kind: 'text', name: 'phone', labelKey: 'address.phone', maxLength: 20, type: 'tel', dir: 'ltr', autoComplete: 'tel' },
  { kind: 'text', name: 'street', labelKey: 'address.street', maxLength: 120, autoComplete: 'street-address' },
  { kind: 'text', name: 'notes', labelKey: 'address.notes', maxLength: 200, optional: true },
];

/**
 * The address fields, with the error for each one drawn directly under it.
 *
 * The governorate comes first and the city after it: the city list stays empty until a
 * governorate is picked, and changing the governorate drops a city that is not in the new
 * one, so the pair the API receives is always one that exists. Both the account's address
 * book and the checkout's "new address" form use this, so a message reads the same in both.
 */
export default function AddressFields({ values, errors = {}, onChange, idPrefix = 'address', showLabel = true }) {
  const { t, lang } = useLang();

  const governorates = useMemo(() => governoratesBy(lang), [lang]);
  const cities = useMemo(() => citiesOf(values.governorateCode, lang), [values.governorateCode, lang]);

  const fields = [
    ...TEXT_FIELDS.filter((field) => showLabel || !field.onlyWithLabel),
    {
      kind: 'select',
      name: 'governorateCode',
      // The element id stays the word a person would use, not the field's storage name.
      idName: 'governorate',
      labelKey: 'address.governorate',
      placeholderKey: 'address.pickGovernorate',
      options: governorates,
    },
    {
      kind: 'select',
      name: 'cityCode',
      idName: 'city',
      labelKey: 'address.city',
      placeholderKey: values.governorateCode ? 'address.pickCity' : 'address.pickCityFirst',
      options: cities,
      disabled: !values.governorateCode,
    },
  ]
    .sort((a, b) => order(a) - order(b));

  // A governorate change empties the city unless the chosen one is still in it, so the
  // form can never hold a city from the governorate the shopper just moved away from.
  function change(name, value) {
    onChange(name, value);
    if (name === 'governorateCode' && !isCityOf(value, values.cityCode)) onChange('cityCode', '');
  }

  // An address saved before the lists existed carries a written governorate, not a code:
  // say so, and let the two pickers replace it on save.
  const legacyPlace = !values.governorateCode && (values.governorate || values.city)
    ? [values.city, values.governorate].filter(Boolean).join(', ')
    : '';

  return (
    <>
      <div className="form-grid">
        {fields.map((field) => {
          const id = `${idPrefix}-${field.idName || field.name}`;
          const error = errors[field.name];
          return (
            <div className={`field${error ? ' has-error' : ''}`} key={field.name}>
              <label htmlFor={id}>
                {t(field.labelKey)}
                {field.optional ? <span className="muted small"> ({t('common.optional')})</span> : null}
              </label>
              {field.kind === 'select' ? (
                <select
                  id={id}
                  value={values[field.name] || ''}
                  onChange={(event) => change(field.name, event.target.value)}
                  disabled={field.disabled}
                  autoComplete={field.name === 'governorateCode' ? 'address-level1' : 'address-level2'}
                  aria-invalid={error ? 'true' : undefined}
                  aria-describedby={error ? `${id}-error` : undefined}
                >
                  <option value="">{t(field.placeholderKey)}</option>
                  {field.options.map((option) => (
                    <option value={option.code} key={option.code}>
                      {option[lang] || option.en}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={id}
                  type={field.type || 'text'}
                  value={values[field.name] || ''}
                  onChange={(event) => change(field.name, event.target.value)}
                  maxLength={field.maxLength}
                  autoComplete={field.autoComplete}
                  dir={field.dir}
                  placeholder={field.name === 'label' ? t('address.labelHint') : undefined}
                  aria-invalid={error ? 'true' : undefined}
                  aria-describedby={error ? `${id}-error` : undefined}
                />
              )}
              {error ? (
                <span className="field-error" id={`${id}-error`} role="alert">
                  {error}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      {legacyPlace ? <p className="form-note address-legacy-place">{t('address.legacyPlace', { place: legacyPlace })}</p> : null}
    </>
  );
}

/** The order the fields are drawn in: the two pickers sit between the street and the notes. */
function order(field) {
  const index = ['label', 'fullName', 'phone', 'street', 'governorateCode', 'cityCode', 'notes'].indexOf(field.name);
  return index === -1 ? 99 : index;
}
