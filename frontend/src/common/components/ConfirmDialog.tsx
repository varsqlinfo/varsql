import { useEffect, useId, useRef } from 'react';
import { create } from 'zustand';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** 세 번째 선택(예: 저장하지 않고 닫기). 있으면 choiceDialog 가 'secondary' 를 돌려준다 */
  secondaryLabel?: string;
  /** 삭제처럼 되돌릴 수 없는 작업이면 확인 버튼을 위험 색으로 */
  destructive?: boolean;
}

export type ConfirmChoice = 'confirm' | 'secondary' | 'cancel';

interface ConfirmState {
  current: (ConfirmOptions & { resolve: (choice: ConfirmChoice) => void }) | null;
}

const useConfirmStore = create<ConfirmState>(() => ({ current: null }));

/**
 * 확인 대화상자(기존 VARSQL.confirmMessage / window.confirm 대체). 확인하면 true.
 * 화면에는 App 의 ConfirmHost 가 하나만 그린다.
 */
export async function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return (await choiceDialog({ ...options, secondaryLabel: undefined })) === 'confirm';
}

/** 선택지가 셋인 확인 대화상자(확인 / secondaryLabel / 취소) */
export function choiceDialog(options: ConfirmOptions): Promise<ConfirmChoice> {
  return new Promise((resolve) => {
    // 이미 열린 대화상자가 있으면 취소로 닫고 새로 연다
    useConfirmStore.getState().current?.resolve('cancel');
    useConfirmStore.setState({ current: { ...options, resolve } });
  });
}

/** 확인 대화상자 표시 영역 */
export function ConfirmHost() {
  const current = useConfirmStore((state) => state.current);
  const titleId = useId();
  const messageId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  const close = (choice: ConfirmChoice) => {
    current?.resolve(choice);
    useConfirmStore.setState({ current: null });
  };

  useEffect(() => {
    if (!current) return undefined;
    // 되돌릴 수 없는 작업이 Enter 로 바로 실행되지 않도록 취소 버튼에 초점을 둔다
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => previous?.focus?.();
  }, [current]);

  if (!current) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        className="w-full max-w-sm rounded-lg border bg-background p-5 shadow-lg"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            close('cancel');
          }
        }}
      >
        <h2 id={titleId} className="text-base font-semibold">{current.title ?? t('확인')}</h2>
        <p id={messageId} className="mt-2 text-sm whitespace-pre-line text-muted-foreground">{current.message}</p>
        <div className="mt-5 flex justify-end gap-2">
          {/* 버튼 순서 : 실행 → 다른 선택 → 취소(항상 오른쪽 끝) */}
          <Button variant={current.destructive ? 'destructive' : 'default'} onClick={() => close('confirm')}>{current.confirmLabel ?? t('확인')}</Button>
          {current.secondaryLabel && <Button variant="outline" onClick={() => close('secondary')}>{current.secondaryLabel}</Button>}
          <Button ref={cancelRef} variant="outline" onClick={() => close('cancel')}>{current.cancelLabel ?? t('취소')}</Button>
        </div>
      </div>
    </div>
  );
}
