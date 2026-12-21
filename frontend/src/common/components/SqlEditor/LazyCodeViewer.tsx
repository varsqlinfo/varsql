import type { ComponentProps } from 'react';
import { lazy, Suspense } from 'react';
import { LoadingView } from '@/common/components/StatusView';
import { t } from '@/common/i18n';

const CodeViewer = lazy(async () => import('./CodeViewer'));

/** CodeViewer 를 처음 쓸 때 Monaco 를 불러온다(설정 화면 첫 로딩을 가볍게) */
export function LazyCodeViewer(props: ComponentProps<typeof CodeViewer>) {
  return (
    <Suspense fallback={<div className={props.className}><LoadingView compact label={t('편집기를 불러오는 중…')} /></div>}>
      <CodeViewer {...props} />
    </Suspense>
  );
}

const DiffViewer = lazy(async () => import('./DiffViewer'));

/** DiffViewer 를 처음 쓸 때 Monaco 를 불러온다 */
export function LazyDiffViewer(props: ComponentProps<typeof DiffViewer>) {
  return (
    <Suspense fallback={<div className={props.className}><LoadingView compact label={t('비교 화면을 불러오는 중…')} /></div>}>
      <DiffViewer {...props} />
    </Suspense>
  );
}
