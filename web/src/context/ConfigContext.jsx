import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';

/**
 * What the API says it will accept, read once when the app starts.
 *
 * The storefront must not guess: whether card payment exists is the server's answer, not a
 * value baked into the bundle, and the same goes for the size limit on a product photo,
 * which is lower on a host that caps the request body. The fallbacks are the strictest
 * answers, so a visitor never sees an option the API would reject, not even on the first
 * paint.
 */
const FALLBACK = {
  payments: { cod: true, card: false },
  uploads: { maxBytes: 4 * 1024 * 1024, formats: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'] },
};

const ConfigContext = createContext(null);

export function ConfigProvider({ children }) {
  const [config, setConfig] = useState(FALLBACK);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await api('/config');
        if (cancelled || !data || !data.payments) return;
        setConfig({
          payments: {
            cod: data.payments.cod !== false,
            card: data.payments.card === true,
          },
          uploads: {
            maxBytes: Number(data.uploads && data.uploads.maxBytes) > 0 ? Number(data.uploads.maxBytes) : FALLBACK.uploads.maxBytes,
            formats: Array.isArray(data.uploads && data.uploads.formats) && data.uploads.formats.length ? data.uploads.formats : FALLBACK.uploads.formats,
          },
        });
      } catch {
        // Unreachable API or a bad response: keep the fallback. Cash on delivery is the
        // one option that works without the server telling us anything.
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo(() => config, [config]);

  return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>;
}

export function useConfig() {
  const context = useContext(ConfigContext);
  if (!context) throw new Error('useConfig must be used inside ConfigProvider');
  return context;
}
