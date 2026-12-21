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

const RichEditor = lazy(() => import('./RichEditor'));

/** HugeRTE 편집기를 처음 쓸 때 읽는다(번들 분리) */
export function LazyRichEditor(props: RichEditorProps) {
  return (
    <Suspense fallback={<div role="status" className="flex items-center justify-center rounded-md border text-sm text-muted-foreground" style={{ height: props.height ?? 360 }}>{t('편집기를 불러오는 중…')}</div>}>
      <RichEditor {...props} />
    </Suspense>
  );
}
