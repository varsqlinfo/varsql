import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { BoardApi } from '@/common/board/apis';
import { BoardPanel } from '@/common/board/BoardPanel';
import { EmptyView } from '@/common/components/StatusView';
import { t } from '@/common/i18n';
import { openWindow } from '@/common/utils/popup';

/** 게시판 새 창 주소(기존 게시판 새창보기). articleId 가 있으면 그 글을 연다 */
export function dbBoardWindowUrl(conuid: string, articleId?: number): string {
  const params = new URLSearchParams({ conuid });
  if (articleId) params.set('articleId', String(articleId));
  return `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/database/board?${params.toString()}`;
}

/** 게시판 새 창 열기 */
export function openDbBoardWindow(conuid: string, articleId?: number) {
  openWindow(dbBoardWindowUrl(conuid, articleId));
}

/** DB 게시판만 보는 화면(SQL 작업 화면 게시판의 새창보기) */
export default function DbBoardPage() {
  const [params] = useSearchParams();
  const conuid = params.get('conuid') ?? '';
  const articleId = Number(params.get('articleId')) || undefined;
  const api = useMemo(() => new BoardApi(`/databases/${encodeURIComponent(conuid)}/board/articles`, conuid), [conuid]);

  if (!conuid) return <EmptyView title={t('데이터베이스를 선택하세요.')} />;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 p-4">
      <h1 className="text-lg font-semibold">{t('게시판')}</h1>
      <BoardPanel api={api} initialArticleId={articleId} />
    </div>
  );
}
