import { GOVERNORATES } from './egypt-locations.js';

/**
 * The storefront's side of the address lists.
 *
 * egypt-locations.js is generated from the API's copy by server/scripts/build-egypt-locations.js,
 * so the pickers here and the validation there can never disagree about which cities a
 * governorate has.
 */
export { GOVERNORATES };

const byCode = new Map(GOVERNORATES.map((entry) => [entry.code, entry]));

function collator(lang) {
  return new Intl.Collator(lang === 'ar' ? 'ar' : 'en');
}

/** The 27 governorates, in the order this reader expects to find them. */
export function governoratesBy(lang) {
  return [...GOVERNORATES].sort((a, b) => collator(lang).compare(a[lang], b[lang]));
}

/** The cities of one governorate, or none before a governorate is picked. */
export function citiesOf(governorateCode, lang) {
  const gov = byCode.get(governorateCode);
  if (!gov) return [];
  return [...gov.cities].sort((a, b) => collator(lang).compare(a[lang], b[lang]));
}

export function governorateName(code, lang) {
  const gov = byCode.get(code);
  return gov ? gov[lang] || gov.en : '';
}

export function cityName(governorateCode, cityCode, lang) {
  const gov = byCode.get(governorateCode);
  const city = gov && gov.cities.find((entry) => entry.code === cityCode);
  return city ? city[lang] || city.en : '';
}

/** Whether this city is one of the governorate's own. The API checks the same pair. */
export function isCityOf(governorateCode, cityCode) {
  return Boolean(cityName(governorateCode, cityCode, 'en'));
}

/**
 * Where an address is, as this reader should see it: from the two codes when the address
 * has them, and from the text it was saved with when it was saved before the lists existed.
 */
export function placeOf(address, lang) {
  if (!address) return { city: '', governorate: '' };
  return {
    city: cityName(address.governorateCode, address.cityCode, lang) || address.city || '',
    governorate: governorateName(address.governorateCode, lang) || address.governorate || '',
  };
}
