import { LoaderCircle, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';

/**
 * SQL 실행 중 편집기 영역 위에 띄우는 로딩(기존 #sql_editor_wrapper 로딩).
 * 경과 시간과 취소 버튼을 보여 준다.
 */
export function ExecutingOverlay({ onCancel }: { onCancel: () => void }) {
  const [seconds, setSeconds] = useState(0);
  const [canceling, setCanceling] = useState(false);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div role="status" aria-live="polite" className="absolute inset-0 z-10 grid place-items-center bg-background/60 backdrop-blur-[1px]">
      <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-sm shadow-md">
        <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden="true" />
        <span>
          {t('SQL 실행 중…')}
          <span className="ml-1 text-xs text-muted-foreground tabular-nums">{t('{0}초', seconds)}</span>
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={canceling}
          onClick={() => {
            setCanceling(true);
            onCancel();
          }}
        >
          <Square />
          {canceling ? t('취소 중…') : t('취소')}
        </Button>
      </div>
    </div>
  );
}
