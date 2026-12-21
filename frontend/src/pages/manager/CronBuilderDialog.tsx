import type { CronPreviewRequest, CronPreviewResult } from '@daracl/cron-builder';
import { CronBuilder, parseCron } from '@daracl/cron-builder';
import { useEffect, useRef } from 'react';
import { Dialog } from '@/common/components/ui/dialog';
import { getLang, t } from '@/common/i18n';
import { fetchCronPreview } from './apis';
import { validCron } from './logic';
import '@daracl/cron-builder/style.css';

/** 일정은 Quartz 로 실행한다 */
const DIALECT = 'quartz';
const DEFAULT_CRON = '0 0 3 * * ?';

/** 서버(Quartz)로 검사하고 다음 실행 시각을 받는다. 시간대는 서버 기본 시간대 */
async function previewProvider(request: CronPreviewRequest): Promise<CronPreviewResult> {
  const result = await fetchCronPreview(request.expression, request.count, request.signal);
  return {
    valid: result.valid,
    expression: result.expression,
    timezone: result.timezone,
    baseTime: result.baseTime,
    nextExecutions: result.nextExecutions,
    errors: result.errors,
  };
}

/** daracl form 의 cron 필드 검사(형식 + Quartz 규칙). 오류면 { message } */
export function cronFieldValidator(_field: unknown, value: unknown) {
  const text = String(value ?? '').trim();
  const message = validCron(text);
  if (message) return { message };
  const parsed = parseCron(text, DIALECT);
  if (!parsed.ok) {
    const issue = parsed.issues[0];
    return { message: t('Quartz cron 식이 올바르지 않습니다{0}. 주기 설정에서 확인하세요.', issue?.field ? `(${issue.field})` : '') };
  }
  return true;
}

/** cron 빌더(@daracl/cron-builder) 대화상자. 적용하면 식을 돌려준다 */
export function CronBuilderDialog({ open, value, onApply, onClose }: { open: boolean; value: string; onApply: (expression: string) => void; onClose: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onApply, onClose });
  callbacks.current = { onApply, onClose };

  useEffect(() => {
    const host = hostRef.current;
    if (!open || !host) return undefined;
    const builder = new CronBuilder(host, {
      dialect: DIALECT,
      value: value.trim() || DEFAULT_CRON,
      // cron 빌더는 한국어 / 영어 문구를 가진다(그 밖의 언어는 영어)
      locale: getLang(),
      // Job 에는 시간대를 저장하지 않는다(서버 기본 시간대로 실행)
      showTimezone: false,
      previewProvider,
      onApply: (result) => callbacks.current.onApply(result.expression),
      onCancel: () => callbacks.current.onClose(),
    });
    return () => builder.destroy();
    // 열 때의 값으로 만든다
  }, [open]);

  return (
    <Dialog open={open} title={t('실행 주기 설정')} onClose={onClose} className="max-w-4xl">
      <div ref={hostRef} />
    </Dialog>
  );
}
