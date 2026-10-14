import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { toast, type ToastItem } from '../lib/toast';

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const unsub = toast.subscribe(setItems);
    return () => {
      unsub();
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="es-toast-host" aria-live="polite" aria-relevant="additions">
      {items.map((item) => (
        <div
          key={item.id}
          className={`es-toast es-toast--${item.tone}`}
          role={item.tone === 'error' ? 'alert' : 'status'}
        >
          <p className="es-toast-msg">{item.message}</p>
          <button
            type="button"
            className="es-toast-dismiss"
            aria-label="Dismiss"
            onClick={() => toast.dismiss(item.id)}
          >
            <X size={14} strokeWidth={2.25} aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
