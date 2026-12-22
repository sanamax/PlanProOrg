import {
  ArrowDownToLine,
  ArrowUpToLine,
  ClipboardPaste,
  Copy,
  Files,
  FlipHorizontal,
  Lock,
  Move,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Unlock,
  User,
} from 'lucide-react';
import type { PlanObject } from '../../types/models';

interface Props {
  x: number;
  y: number;
  target: PlanObject | null;
  hasClipboard: boolean;
  onClose: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDelete: () => void;
  onRotate90: () => void;
  onFlipDoor: () => void;
  onToggleLock: () => void;
  onBringFront: () => void;
  onSendBack: () => void;
  onFocusProperties: () => void;
  onOpenEmployee?: () => void;
  onSplitRoom?: () => void;
}

export function PlanContextMenu({
  x,
  y,
  target,
  hasClipboard,
  onClose,
  onDuplicate,
  onCopy,
  onPaste,
  onDelete,
  onRotate90,
  onFlipDoor,
  onToggleLock,
  onBringFront,
  onSendBack,
  onFocusProperties,
  onOpenEmployee,
  onSplitRoom,
}: Props) {
  const safeX = Math.min(x, window.innerWidth - 230);
  const safeY = Math.min(y, window.innerHeight - 360);

  const item = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    opts?: { danger?: boolean; disabled?: boolean }
  ) => (
    <button
      type="button"
      disabled={opts?.disabled}
      onClick={() => {
        if (opts?.disabled) return;
        onClick();
        onClose();
      }}
      className={`flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs transition-colors ${
        opts?.disabled
          ? 'cursor-not-allowed text-[#475569]'
          : opts?.danger
          ? 'text-rose-300 hover:bg-rose-500/15 hover:text-rose-200'
          : 'text-[#cbd5e1] hover:bg-[#252e3f] hover:text-white'
      }`}
    >
      <span className="shrink-0 opacity-80">{icon}</span>
      <span>{label}</span>
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        className="fixed min-w-[210px] rounded-lg border border-[#334057] bg-[#171d27] py-1.5 shadow-2xl"
        style={{ left: safeX, top: safeY }}
        onClick={(e) => e.stopPropagation()}
      >
        {target ? (
          <>
            <div className="border-b border-[#252e3f] px-3 pb-1.5 mb-1 text-[11px] font-medium text-[#64748b] truncate">
              {target.label || target.kind}
            </div>
            {target.kind === 'employee_card' && target.employeeId && onOpenEmployee &&
              item('Карточка сотрудника', <User className="h-3.5 w-3.5" />, onOpenEmployee)}
            {item('Свойства объекта', <SlidersHorizontal className="h-3.5 w-3.5" />, onFocusProperties)}
            {item('Переместить / изменить', <Move className="h-3.5 w-3.5" />, onFocusProperties)}
            {item('Дублировать', <Files className="h-3.5 w-3.5" />, onDuplicate)}
            {item('Копировать', <Copy className="h-3.5 w-3.5" />, onCopy)}
            {item('Вставить', <ClipboardPaste className="h-3.5 w-3.5" />, onPaste, { disabled: !hasClipboard })}
            <div className="my-1 border-t border-[#252e3f]" />
            {item('Повернуть на 90°', <RotateCw className="h-3.5 w-3.5" />, onRotate90, { disabled: target.locked })}
            {target.kind === 'door' &&
              item('Изменить открывание', <FlipHorizontal className="h-3.5 w-3.5" />, onFlipDoor)}
            {target.kind === 'room' && onSplitRoom &&
              item('Разделить помещение', <SlidersHorizontal className="h-3.5 w-3.5" />, onSplitRoom)}
            {item(
              target.locked ? 'Разблокировать' : 'Заблокировать',
              target.locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />,
              onToggleLock
            )}
            <div className="my-1 border-t border-[#252e3f]" />
            {item('На передний план', <ArrowUpToLine className="h-3.5 w-3.5" />, onBringFront)}
            {item('На задний план', <ArrowDownToLine className="h-3.5 w-3.5" />, onSendBack)}
            <div className="my-1 border-t border-[#252e3f]" />
            {item('Удалить', <Trash2 className="h-3.5 w-3.5" />, onDelete, { danger: true })}
          </>
        ) : (
          <>
            {item('Вставить', <ClipboardPaste className="h-3.5 w-3.5" />, onPaste, { disabled: !hasClipboard })}
          </>
        )}
      </div>
    </div>
  );
}
