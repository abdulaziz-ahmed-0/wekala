import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const CartContext = createContext(null);
const STORAGE_KEY = 'wekala.cart';

function readCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((line) => line && line.id && line.quantity > 0) : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [lines, setLines] = useState(readCart);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  }, [lines]);

  const add = useCallback((product, quantity = 1) => {
    setLines((current) => {
      const existing = current.find((line) => line.id === String(product.id || product._id));
      if (existing) {
        const nextQty = Math.min(existing.quantity + quantity, product.stock || 20);
        return current.map((line) => (line.id === existing.id ? { ...line, quantity: nextQty, stock: product.stock } : line));
      }
      return [
        ...current,
        {
          id: String(product.id || product._id),
          slug: product.slug,
          name: product.name,
          image: product.image,
          price: product.price,
          stock: product.stock,
          quantity: Math.min(quantity, product.stock || 20),
        },
      ];
    });
  }, []);

  const setQuantity = useCallback((id, quantity) => {
    setLines((current) =>
      current
        .map((line) => (line.id === id ? { ...line, quantity: Math.max(0, Math.min(quantity, line.stock || 20)) } : line))
        .filter((line) => line.quantity > 0)
    );
  }, []);

  const remove = useCallback((id) => {
    setLines((current) => current.filter((line) => line.id !== id));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const value = useMemo(() => {
    const count = lines.reduce((sum, line) => sum + line.quantity, 0);
    const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
    return { lines, count, subtotal, add, setQuantity, remove, clear };
  }, [lines, add, setQuantity, remove, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used inside CartProvider');
  return context;
}
