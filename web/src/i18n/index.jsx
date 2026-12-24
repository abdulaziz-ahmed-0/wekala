import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import en from './en.json';
import ar from './ar.json';

const dictionaries = { en, ar };
const STORAGE_KEY = 'wekala.lang';

const LangContext = createContext(null);

function lookup(dictionary, key) {
  return key.split('.').reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), dictionary);
}

export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    return saved === 'ar' || saved === 'en' ? saved : 'en';
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const t = useCallback(
    (key, vars) => {
      const value = lookup(dictionaries[lang], key) ?? lookup(dictionaries.en, key);
      if (typeof value !== 'string') return key;
      if (!vars) return value;
      return value.replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined ? vars[name] : match));
    },
    [lang]
  );

  const value = useMemo(() => {
    const formatPrice = (amount) => {
      const rounded = Math.round(Number(amount) || 0);
      if (lang === 'ar') return `${rounded.toLocaleString('ar-EG')} ج.م`;
      return `EGP ${rounded.toLocaleString('en-US')}`;
    };
    const formatDate = (input) =>
      new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(
        new Date(input)
      );
    const pick = (field) => {
      if (!field) return '';
      if (typeof field === 'string') return field;
      return field[lang] || field.en || '';
    };
    return { lang, setLang, toggleLang: () => setLang((current) => (current === 'en' ? 'ar' : 'en')), t, pick, formatPrice, formatDate };
  }, [lang, t]);

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  const context = useContext(LangContext);
  if (!context) throw new Error('useLang must be used inside LangProvider');
  return context;
}
