import { createContext, useContext, useState, useCallback, useRef } from 'react';
import Modal from '../components/Modal';

const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const resolver = useRef(null);

  const confirmAction = useCallback((opts = {}) => {
    setState({
      title: opts.title || 'Emin misiniz?',
      message: opts.message || '',
      confirmLabel: opts.confirmLabel || 'Onayla',
      danger: !!opts.danger,
    });
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  function settle(result) {
    setState(null);
    if (resolver.current) {
      resolver.current(result);
      resolver.current = null;
    }
  }

  return (
    <ConfirmContext.Provider value={confirmAction}>
      {children}
      <Modal open={!!state} onClose={() => settle(false)} title={state?.title || ''} maxWidth="max-w-sm">
        {state && (
          <div>
            <p className="text-sm text-slate">{state.message}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => settle(false)} className="rounded px-4 py-2 text-sm text-slate hover:text-ink">
                Vazgeç
              </button>
              <button
                onClick={() => settle(true)}
                className="rounded px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                style={{ backgroundColor: state.danger ? '#c43d3d' : 'var(--color-ink)' }}
              >
                {state.confirmLabel}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm, ConfirmProvider içinde kullanılmalıdır.');
  return ctx;
}
