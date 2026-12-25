import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useUiStore } from '../store/useUiStore';

export function Toast() {
  const toast = useUiStore((state) => state.toast);
  const clearToast = useUiStore((state) => state.clearToast);

  useEffect(() => {
    if (!toast) return;
    const id = toast.id;
    const timer = window.setTimeout(() => clearToast(id), 3600);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  if (!toast) return null;
  const Icon = toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertCircle : Info;
  return (
    <div className={`toast toast-${toast.tone} no-print`} role="status" aria-live="polite">
      <Icon size={17} aria-hidden />
      <span>{toast.message}</span>
      <button type="button" className="toast-close" onClick={() => clearToast(toast.id)} aria-label="Dismiss message">
        <X size={14} />
      </button>
    </div>
  );
}
