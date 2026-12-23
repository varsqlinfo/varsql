import { lazy, Suspense } from 'react';
import { t } from '@/common/i18n';

export interface RichEditorProps {
  id?: string;
  /** 스크린 리더용 이름 */
  label: string;
  /** HTML */
  value: string;
  onChange: (html: string) => void;
  height?: number;
  /** 댓글처럼 작은 편집기(도구 줄임, 상태 줄 없음) */
  compact?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

/**
 * 읽는 순서를 지킨다: 본체 → 모델 / 테마 / 스킨 / 플러그인 → 편집기 화면.
 * 플러그인은 전역 hugerte 에 자기를 등록하는데, 한꺼번에 import 하면 빌드 결과에서 플러그인이 본체보다 먼저 실행된다.
 */
const RichEditor = lazy(async () => {
  const core = await import('hugerte');
  const target = globalThis as { hugerte?: unknown };
  if (!target.hugerte) target.hugerte = core.default;
  await import('./hugerteParts');
  return import('./RichEditor');
});

/** HugeRTE 편집기를 처음 쓸 때 읽는다(번들 분리) */
export function LazyRichEditor(props: RichEditorProps) {
  return (
    <Suspense fallback={<div role="status" className="flex items-center justify-center rounded-md border text-sm text-muted-foreground" style={{ height: props.height ?? 360 }}>{t('편집기를 불러오는 중…')}</div>}>
      <RichEditor {...props} />
    </Suspense>
  );
}
