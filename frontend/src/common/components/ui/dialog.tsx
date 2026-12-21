import type { KeyboardEvent, ReactNode } from 'react';
import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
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
  className?: string;
  /** 열릴 때 초점을 줄 요소의 id. 없으면 본문의 첫 입력 요소 */
  initialFocusId?: string;
  /** 닫힐 때 초점을 직접 옮겼으면 true(그러면 열기 전 초점으로 돌아가지 않는다) */
  finalFocus?: () => boolean;
}

/** 열린 대화상자 순서(맨 뒤가 맨 위) */
const openDialogs: symbol[] = [];

/** 모달 대화상자: Esc / 바깥 클릭으로 닫고, Tab 초점은 대화상자 안에서만 돈다. 닫히면 열기 전 초점으로 돌아간다 */
export function Dialog({ open, title, onClose, children, footer, className, initialFocusId, finalFocus }: DialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const finalFocusRef = useRef(finalFocus);
  finalFocusRef.current = finalFocus;

  useEffect(() => {
    if (!open) return undefined;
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

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className={cn('flex max-h-full w-full max-w-lg flex-col rounded-lg border bg-background shadow-lg outline-none', className)}
      >
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-base font-semibold">{title}</h2>
          <Button variant="ghost" size="icon" aria-label={t('닫기')} onClick={() => onCloseRef.current()}>
            <X />
          </Button>
        </div>
        <div data-dialog-body className="min-h-0 flex-1 overflow-auto p-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}
