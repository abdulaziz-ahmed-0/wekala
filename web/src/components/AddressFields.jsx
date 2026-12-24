import { useLang } from '../i18n';

/** A blank address: the shape the account form and the checkout form both start from. */
export const EMPTY_ADDRESS = {
  label: '',
  fullName: '',
  phone: '',
  street: '',
  city: '',
  governorate: '',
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
  if (value('city').length < 2) errors.city = t('address.errCity');
  if (value('governorate').length < 2) errors.governorate = t('address.errGovernorate');
  if (value('notes').length > 200) errors.notes = t('address.errNotes');

  return errors;
}

const FIELDS = [
  { name: 'label', labelKey: 'address.label', maxLength: 30, autoComplete: 'off', optional: true },
  { name: 'fullName', labelKey: 'address.fullName', maxLength: 80, autoComplete: 'name' },
  { name: 'phone', labelKey: 'address.phone', maxLength: 20, type: 'tel', dir: 'ltr', autoComplete: 'tel' },
  { name: 'street', labelKey: 'address.street', maxLength: 120, autoComplete: 'street-address' },
  { name: 'city', labelKey: 'address.city', maxLength: 60, autoComplete: 'address-level2' },
  { name: 'governorate', labelKey: 'address.governorate', maxLength: 60, autoComplete: 'address-level1' },
  { name: 'notes', labelKey: 'address.notes', maxLength: 200, optional: true },
];

/**
 * The seven address fields, with the error for each one drawn directly under it.
 * Both the account's address book and the checkout's "new address" form use this,
 * so a message reads the same in both places.
 */
export default function AddressFields({ values, errors = {}, onChange, idPrefix = 'address', showLabel = true }) {
  const { t } = useLang();
  // The checkout asks for a delivery address, not a saved one, so it leaves the label out.
  const fields = showLabel ? FIELDS : FIELDS.filter((field) => field.name !== 'label');

  return (
    <div className="form-grid">
      {fields.map((field) => {
        const id = `${idPrefix}-${field.name}`;
        const error = errors[field.name];
        return (
          <div className={`field${error ? ' has-error' : ''}`} key={field.name}>
            <label htmlFor={id}>
              {t(field.labelKey)}
              {field.optional ? <span className="muted small"> ({t('common.optional')})</span> : null}
            </label>
            <input
              id={id}
              type={field.type || 'text'}
              value={values[field.name] || ''}
              onChange={(event) => onChange(field.name, event.target.value)}
              maxLength={field.maxLength}
              autoComplete={field.autoComplete}
              dir={field.dir}
              placeholder={field.name === 'label' ? t('address.labelHint') : undefined}
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
            />
            {error ? (
              <span className="field-error" id={`${id}-error`} role="alert">
                {error}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
