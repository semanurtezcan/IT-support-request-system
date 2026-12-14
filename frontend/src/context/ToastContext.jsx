import { createContext, useContext, useState, useCallback, useRef } from 'react';
import { CheckCircle2, XCircle, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const counter = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message, type = 'success') => {
    const id = ++counter.current;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => dismiss(id), 4000);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto flex w-80 items-start gap-2.5 rounded-lg border bg-surface px-4 py-3 text-sm shadow-lg"
            style={{ borderColor: t.type === 'error' ? '#c43d3d4d' : '#3f8f5f4d' }}
          >
            {t.type === 'error' ? (
              <XCircle size={18} style={{ color: '#c43d3d' }} className="mt-0.5 shrink-0" />
            ) : (
              <CheckCircle2 size={18} style={{ color: '#3f8f5f' }} className="mt-0.5 shrink-0" />
            )}
            <p className="flex-1 text-ink">{t.message}</p>
            <button onClick={() => dismiss(t.id)} className="text-slate hover:text-ink" aria-label="Kapat">
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast, ToastProvider içinde kullanılmalıdır.');
  return ctx;
}
