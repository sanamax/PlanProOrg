import { AlertTriangle, X } from 'lucide-react';

interface Props {
  open: boolean;
  title: string;
  description: string;
  relatedCount?: number;
  relatedSummary?: string;
  confirmLabel?: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onArchiveWithChildren?: () => void;
  onMoveOption?: () => void;
}

export function ArchiveConfirmModal({
  open,
  title,
  description,
  relatedCount = 0,
  relatedSummary,
  confirmLabel = 'Подтвердить',
  danger = false,
  onCancel,
  onConfirm,
  onArchiveWithChildren,
  onMoveOption,
}: Props) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-xl border border-[#334057] bg-[#141922] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#252e3f] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className={`h-5 w-5 shrink-0 ${danger ? 'text-rose-400' : 'text-amber-400'}`} />
            <h3 className="text-base font-semibold text-[#e6eaf0]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded p-1 text-[#94a3b8] hover:bg-[#1a212e] hover:text-white"
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-sm text-[#cbd5e1]">
          <p className="leading-relaxed">{description}</p>
          {relatedCount > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              Обнаружены связанные объекты ({relatedCount}): {relatedSummary || 'сотрудники, помещения или оборудование'}.
              Выберите действие ниже.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#252e3f] px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-[#252e3f] bg-[#1a212e] px-3.5 py-1.5 text-xs font-medium text-[#cbd5e1] hover:text-white"
          >
            Отмена
          </button>
          {relatedCount > 0 && onMoveOption && (
            <button
              type="button"
              onClick={onMoveOption}
              className="rounded-md border border-[#3b82f6]/50 bg-[#3b82f6]/15 px-3.5 py-1.5 text-xs font-medium text-[#93c5fd] hover:bg-[#3b82f6]/25"
            >
              Переместить связанных
            </button>
          )}
          {relatedCount > 0 && onArchiveWithChildren ? (
            <button
              type="button"
              onClick={onArchiveWithChildren}
              className="rounded-md bg-amber-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-amber-500"
            >
              Архивировать вместе
            </button>
          ) : (
            <button
              type="button"
              onClick={onConfirm}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium text-white ${
                danger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-[#3b82f6] hover:bg-[#2563eb]'
              }`}
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
