import React, { createContext, useContext, useState, ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
}

export interface ConfirmDialogOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'default';
  onConfirm: () => void | Promise<void>;
}

interface ToastContextType {
  toast: (options: { type?: ToastType; title: string; description?: string }) => void;
  toastSuccess: (title: string, description?: string) => void;
  toastError: (title: string, description?: string) => void;
  toastWarning: (title: string, description?: string) => void;
  confirm: (options: ConfirmDialogOptions) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmModal, setConfirmModal] = useState<(ConfirmDialogOptions & { isOpen: boolean }) | null>(null);
  const [confirming, setConfirming] = useState(false);

  const addToast = ({ type = 'success', title, description }: { type?: ToastType; title: string; description?: string }) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    const newToast: ToastItem = { id, type, title, description };
    setToasts((prev) => [...prev, newToast]);

    setTimeout(() => {
      removeToast(id);
    }, 4500);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const toastSuccess = (title: string, description?: string) => addToast({ type: 'success', title, description });
  const toastError = (title: string, description?: string) => addToast({ type: 'error', title, description });
  const toastWarning = (title: string, description?: string) => addToast({ type: 'warning', title, description });

  const confirm = (options: ConfirmDialogOptions) => {
    setConfirmModal({ ...options, isOpen: true });
  };

  const handleConfirmAction = async () => {
    if (!confirmModal) return;
    setConfirming(true);
    try {
      await confirmModal.onConfirm();
    } catch (err) {
      console.error("Error during confirmed action:", err);
    } finally {
      setConfirming(false);
      setConfirmModal(null);
    }
  };

  return (
    <ToastContext.Provider value={{ toast: addToast, toastSuccess, toastError, toastWarning, confirm }}>
      {children}

      {/* Global Toast Container */}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl shadow-lg border text-sm transition-all animate-in slide-in-from-bottom-3 duration-200
              ${t.type === 'success' ? 'bg-white border-emerald-200 text-zinc-900 shadow-emerald-900/5' : ''}
              ${t.type === 'error' ? 'bg-white border-red-200 text-zinc-900 shadow-red-900/5' : ''}
              ${t.type === 'warning' ? 'bg-white border-amber-200 text-zinc-900 shadow-amber-900/5' : ''}
              ${t.type === 'info' ? 'bg-white border-zinc-200 text-zinc-900 shadow-zinc-900/5' : ''}
            `}
          >
            <div className="shrink-0 mt-0.5">
              {t.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
              {t.type === 'error' && <XCircle className="w-5 h-5 text-red-600" />}
              {t.type === 'warning' && <AlertTriangle className="w-5 h-5 text-amber-500" />}
              {t.type === 'info' && <Info className="w-5 h-5 text-blue-500" />}
            </div>

            <div className="flex-1">
              <p className="font-semibold text-zinc-900 leading-tight">{t.title}</p>
              {t.description && <p className="text-xs text-zinc-500 mt-1 leading-normal">{t.description}</p>}
            </div>

            <button aria-label="Close"
              onClick={() => removeToast(t.id)}
              className="text-zinc-400 hover:text-zinc-600 shrink-0 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Global Destructive Action Confirmation Modal */}
      {confirmModal?.isOpen && (
        <div className="fixed inset-0 z-[110] bg-zinc-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-6">
              <div className="flex items-center gap-3 mb-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0
                  ${confirmModal.variant === 'danger' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'}`}>
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-zinc-900 text-base">{confirmModal.title}</h3>
                  <span className="text-xs font-medium text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                    Destructive Action Warning
                  </span>
                </div>
              </div>

              <p className="text-sm text-zinc-600 leading-relaxed">
                {confirmModal.description}
              </p>

              <div className="mt-6 flex justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={confirming}
                  onClick={() => setConfirmModal(null)}
                  className="text-sm"
                >
                  {confirmModal.cancelLabel || 'Cancel'}
                </Button>
                <Button
                  type="button"
                  disabled={confirming}
                  onClick={handleConfirmAction}
                  className={`text-sm ${
                    confirmModal.variant === 'danger'
                      ? 'bg-red-600 hover:bg-red-700 text-white'
                      : 'bg-amber-600 hover:bg-amber-700 text-white'
                  }`}
                >
                  {confirming ? 'Processing...' : (confirmModal.confirmLabel || 'Delete Record')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
