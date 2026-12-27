import type { KeyboardEvent, ReactNode, PointerEvent as ReactPointerEvent } from 'react';
import { X } from 'lucide-react';
import { createContext, use, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface DialogProps {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** 머리줄 오른쪽(닫기 버튼 앞)에 두는 버튼 등 */
  headerActions?: ReactNode;
  className?: string;
  /** 열릴 때 초점을 줄 요소의 id. 없으면 본문의 첫 입력 요소 */
  initialFocusId?: string;
  /** 닫힐 때 초점을 직접 옮겼으면 true(그러면 열기 전 초점으로 돌아가지 않는다) */
  finalFocus?: () => boolean;
}

/** 안쪽 대화상자를 바깥(어두운 배경) 클릭으로 닫을지. 기본은 닫는다 */
const BackdropCloseContext = createContext(true);

/** 이 안에서 여는 대화상자(그 안에서 다시 여는 것 포함)는 바깥을 눌러도 닫히지 않는다. Esc 와 닫기 버튼은 그대로다 */
export function DialogBackdropLock({ children }: { children: ReactNode }) {
  return <BackdropCloseContext value={false}>{children}</BackdropCloseContext>;
}

/** 열린 대화상자 순서(맨 뒤가 맨 위) */
const openDialogs: symbol[] = [];

/** 끌어 옮길 때 화면 안에 남겨 둘 머리줄 크기(px). 이만큼은 보여서 다시 잡을 수 있다 */
const DRAG_KEEP = { x: 80, y: 40 };

/**
 * 모달 대화상자: Esc / 바깥 클릭(DialogBackdropLock 안에서는 제외)으로 닫고, Tab 초점은 대화상자 안에서만 돈다. 닫히면 열기 전 초점으로 돌아간다.
 * 머리줄(제목)을 잡고 끌어 옮길 수 있다. 다시 열면 가운데로 돌아온다.
 * body 에 그린다 — 레이아웃 패널 안에서 열어도 패널 사이 스플리터 등에 가려지지 않게.
 */
export function Dialog({ open, title, onClose, children, footer, headerActions, className, initialFocusId, finalFocus }: DialogProps) {
  const closeOnBackdrop = use(BackdropCloseContext);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const finalFocusRef = useRef(finalFocus);
  finalFocusRef.current = finalFocus;
  // 끌어 옮긴 거리
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; baseX: number; baseY: number; minX: number; maxX: number; minY: number; maxY: number } | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    setOffset({ x: 0, y: 0 });
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const target = (initialFocusId ? document.getElementById(initialFocusId) : null)
      ?? panel?.querySelector('[data-dialog-body]')?.querySelector<HTMLElement>(FOCUSABLE)
      ?? panel;
    target?.focus();
    const me = Symbol('dialog');
    openDialogs.push(me);
    // 누른 버튼이 비활성화되면 초점이 body 로 빠진다(blur 이벤트도 없다). 그때도 Esc 로 닫고 Tab 은 대화상자로 돌린다
    const onDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== me) return;
      const active = document.activeElement;
      if (active && active !== document.body) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      } else if (event.key === 'Tab') {
        event.preventDefault();
        panelRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onDocumentKeyDown);
    return () => {
      document.removeEventListener('keydown', onDocumentKeyDown);
      openDialogs.splice(openDialogs.indexOf(me), 1);
      if (finalFocusRef.current?.()) return;
      previous?.focus?.();
    };
  }, [open, initialFocusId]);

  if (!open) return null;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onCloseRef.current();
      return;
    }
    if (event.key !== 'Tab' || !panelRef.current) return;
    const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onDragStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    // 왼쪽 버튼으로 머리줄을 잡았을 때만. 닫기 버튼 등은 그대로 누른다
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, a, input, select, textarea') || !panelRef.current) return;
    const rect = panelRef.current.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseX: offset.x,
      baseY: offset.y,
      // 머리줄이 화면 밖으로 나가지 않게 움직일 수 있는 범위
      minX: offset.x - rect.left - rect.width + DRAG_KEEP.x,
      maxX: offset.x + window.innerWidth - rect.left - DRAG_KEEP.x,
      minY: offset.y - rect.top,
      maxY: offset.y + window.innerHeight - rect.top - DRAG_KEEP.y,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  };
  const onDragMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setOffset({
      x: Math.min(drag.maxX, Math.max(drag.minX, drag.baseX + event.clientX - drag.startX)),
      y: Math.min(drag.maxY, Math.max(drag.minY, drag.baseY + event.clientY - drag.startY)),
    });
  };
  const onDragEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        style={offset.x || offset.y ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : undefined}
        className={cn('flex max-h-full w-full max-w-lg flex-col rounded-lg border bg-background shadow-lg outline-none', className)}
      >
        <div
          data-dialog-header
          className="flex cursor-move touch-none items-center gap-2 border-b px-4 py-3 select-none"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
        >
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h2>
          {headerActions}
          <Button variant="ghost" size="icon" aria-label={t('닫기')} onClick={() => onCloseRef.current()}>
            <X />
          </Button>
        </div>
        <div data-dialog-body className="min-h-0 flex-1 overflow-auto p-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-4 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
