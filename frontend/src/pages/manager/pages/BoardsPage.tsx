import type { Article, ArticleCategory } from '@/common/board/apis';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BoardApi, categoryLabel } from '@/common/board/apis';
import { ArticleDetail, ArticleWrite } from '@/common/board/BoardPanel';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { useDatabaseOptions } from '../components';

/** 오른쪽 영역: 안내 / 글 읽기 / 글쓰기·고치기 */
type View = { mode: 'none' } | { mode: 'detail'; articleId: number } | { mode: 'write'; article: Article | null };

type GridArticle = Article & { titleText: string; categoryText: string };

const FIELDS = [
  { name: 'categoryText', label: t('카테고리'), width: 110 },
  { name: 'titleText', label: t('제목'), width: 220 },
  { name: 'authorName', label: t('작성자'), width: 80 },
  { name: 'regDt', label: t('작성일'), width: 120, align: 'center' as const },
];

/** 목록 제목: 공지 표시와 댓글 수를 붙인다 */
export function articleTitle(article: Pick<Article, 'title' | 'noticeYn' | 'commentCnt'>): string {
  return `${article.noticeYn === 'Y' ? t('[공지] ') : ''}${article.title}${article.commentCnt > 0 ? ` [${article.commentCnt}]` : ''}`;
}

/** 게시판 관리(기존 manager/board): 왼쪽 글 목록 그리드, 오른쪽에 고른 글의 상세(댓글 / 고치기 / 삭제)와 글쓰기 */
export default function BoardsPage() {
  const { databases, loaded } = useDatabaseOptions();
  const [vconnid, setVconnid] = useState('');
  const [view, setView] = useState<View>({ mode: 'none' });
  const gridRef = useRef<ListGridHandle>(null);

  useEffect(() => {
    if (!vconnid && databases.length > 0) setVconnid(databases[0].vconnid);
  }, [databases, vconnid]);

  // DB 를 바꾸면 오른쪽을 비운다
  useEffect(() => setView({ mode: 'none' }), [vconnid]);

  const api = useMemo(() => (vconnid ? new BoardApi(`/manager/boards/${vconnid}/articles`, vconnid) : null), [vconnid]);

  // 카테고리(공통코드 articleCatg 의 하위 코드 — 모든 DB 게시판이 같이 쓴다). 읽지 못하면 조건 없이 쓴다
  const [categories, setCategories] = useState<ArticleCategory[]>([]);
  const [category, setCategory] = useState('');
  useEffect(() => {
    let alive = true;
    if (!api) return undefined;
    api.categories().then((items) => alive && setCategories(items), () => alive && setCategories([]));
    return () => {
      alive = false;
    };
  }, [api]);

  const load = async (query: PageQuery) => {
    if (!api) return { list: [], pagination: null };
    const result = await api.list(query, category);
    return { ...result, list: result.list.map((item) => ({ ...item, titleText: articleTitle(item), categoryText: categoryLabel(categories, item.articleCatg) })) };
  };
  const reload = () => gridRef.current?.reload();

  return (
    <section>
      <PageHeader title={t('게시판 관리')} description={t('DB 마다 있는 게시판입니다. 왼쪽에서 글을 고르면 오른쪽에 내용과 댓글을 보여 줍니다.')} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <ListGrid<GridArticle>
          ref={gridRef}
          label={t('글 목록')}
          fields={FIELDS}
          load={load}
          deps={[vconnid, category, categories.length]}
          dropdowns={[
            { name: 'vconnid', label: 'DB', width: 160, options: databases.map((db) => ({ label: db.vname, value: db.vconnid })), value: vconnid, onChange: setVconnid },
            { name: 'articleCatg', label: t('카테고리'), width: 150, options: [{ label: t('전체 카테고리'), value: '' }, ...categories.map((item) => ({ label: item.codeName || item.code, value: item.codeId }))], value: category, onChange: setCategory },
          ]}
          searchPlaceholder={t('제목 / 내용')}
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          height={adminGridHeight()}
          pageSizes={[ADMIN_PAGE_SIZE, 50, 100]}
          rowIdField="articleId"
          onRowClick={(item) => setView({ mode: 'detail', articleId: item.articleId })}
          rowClickFields={['titleText']}
        />
        <section aria-label={t('글 상세')} className="flex min-w-0 flex-col rounded-md border p-4">
          {/* 새 글 쓰기는 상세 영역에 둔다(쓰는 중에는 숨긴다) */}
          {api && view.mode !== 'write' && (
            <div className="mb-3 flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setView({ mode: 'write', article: null })}>{t('글쓰기')}</Button>
            </div>
          )}
          {!api && loaded && <p className="text-sm text-muted-foreground">{t('DB 를 고르세요.')}</p>}
          {api && view.mode === 'none' && <p className="text-sm text-muted-foreground">{t('왼쪽 목록에서 글을 고르거나 [글쓰기] 를 누르세요.')}</p>}
          {api && view.mode === 'detail' && (
            <ArticleDetail
              key={view.articleId}
              api={api}
              articleId={view.articleId}
              onEdit={(article) => setView({ mode: 'write', article })}
              onDeleted={() => {
                setView({ mode: 'none' });
                reload();
              }}
              onChanged={reload}
            />
          )}
          {api && view.mode === 'write' && (
            <ArticleWrite
              key={view.article?.articleId ?? 'new'}
              api={api}
              article={view.article}
              onCancel={() => setView(view.article ? { mode: 'detail', articleId: view.article.articleId } : { mode: 'none' })}
              onSaved={() => {
                reload();
                setView(view.article ? { mode: 'detail', articleId: view.article.articleId } : { mode: 'none' });
              }}
            />
          )}
        </section>
      </div>
    </section>
  );
}
