import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { useApp } from '../../store/AppContext';

export function ToastStack() {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="no-print pointer-events-none fixed right-4 bottom-4 z-[80] flex flex-col gap-2">
      {toasts.map((t) => {
        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'warning'
            ? AlertTriangle
            : t.tone === 'error'
            ? XCircle
            : Info;
        const accent =
          t.tone === 'success'
            ? 'text-emerald-400'
            : t.tone === 'warning'
            ? 'text-amber-400'
            : t.tone === 'error'
            ? 'text-rose-400'
            : 'text-[#60a5fa]';
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-lg border border-[#334057] bg-[#1a212e] px-3.5 py-2.5 text-xs font-medium text-[#e6eaf0] shadow-xl"
          >
            <Icon className={`h-4 w-4 shrink-0 ${accent}`} />
            <span className="flex-1">{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-[#64748b] hover:text-white"
              aria-label="Скрыть уведомление"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
