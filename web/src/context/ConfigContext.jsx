import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';

/**
 * What the API says it will accept, read once when the app starts.
 *
 * The storefront must not guess: whether card payment exists is the server's answer,
 * not a value baked into the bundle. The fallback is cash only, so a visitor never
 * sees a card option the API would reject, not even on the first paint.
 */
const FALLBACK = { payments: { cod: true, card: false } };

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
