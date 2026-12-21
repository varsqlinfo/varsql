import type { PanelComponentProps } from 'varsql-layout/react';
import type { GlossaryRow } from '../apis/tools';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { BoardApi } from '@/common/board/apis';
import { BoardPanel } from '@/common/board/BoardPanel';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { Paginator } from '@/common/components/Paginator';
import { SearchForm } from '@/common/components/SearchForm';
import { usePagedList } from '@/common/hooks/usePagedList';
import { t } from '@/common/i18n';
import { openDbBoardWindow } from '@/pages/database/board';
import { searchGlossary, searchSqlHistory } from '../apis/tools';
import { useWorkspace } from '../store';

const GLOSSARY_FIELDS = [
  { name: 'word', label: t('용어'), width: 110 },
  { name: 'wordEn', label: t('영문'), width: 120 },
  { name: 'wordAbbr', label: t('약어'), width: 90 },
  { name: 'wordDesc', label: t('설명'), width: 200 },
];

/**
 * 용어 사전(기존 플러그인 glossary). 그리드 toolbar 의 검색과 아래쪽 쪽 번호로 서버에서 조회한다.
 * 더블클릭하면 약어(없으면 영문 / 용어)를 편집기에 넣는다.
 */
export function GlossaryPanel({ panel }: PanelComponentProps) {
  const conuid = useWorkspace((state) => state.conuid);
  const editorInsert = useWorkspace((state) => state.editorInsert);
  const load = useCallback((query: PageQuery) => searchGlossary(conuid, query), [conuid]);
  const insert = (item: GlossaryRow) => {
    if (!editorInsert) {
      toast.info(t('SQL 편집기를 먼저 여세요.'));
      return;
    }
    editorInsert(item.wordAbbr || item.wordEn || item.word || '');
  };

  return (
    <div className="text-xs" style={{ height: panel.height }} data-testid="glossary-grid" title={t('두 번 누르면 약어를 편집기에 넣습니다')}>
      <ListGrid<GlossaryRow>
        label={t('용어')}
        fields={GLOSSARY_FIELDS}
        load={load}
        searchPlaceholder={t('용어 / 영문 / 약어')}
        pageSize={20}
        rowIdField="wordIdx"
        height={Math.max(120, Math.floor(panel.height))}
        deps={[conuid]}
        onRowDblClick={insert}
      />
    </div>
  );
}

/** 내 SQL 실행 이력(기존 플러그인 history). 두 번 누르면 SQL 을 편집기에 넣는다 */
export function HistoryPanel({ panel }: PanelComponentProps) {
  const conuid = useWorkspace((state) => state.conuid);
  const editorInsert = useWorkspace((state) => state.editorInsert);
  const list = usePagedList((query) => searchSqlHistory(conuid, query), [conuid], 20);

  return (
    <div className="flex flex-col gap-1.5 overflow-auto p-2 text-xs" style={{ height: panel.height }}>
      <div className="flex gap-1">
        <SearchForm className="flex-1" label={t('SQL 이력 검색')} placeholder="SQL" value={list.keyword} onChange={list.setKeyword} onSearch={list.search} />
      </div>
      {list.error && <p role="alert" className="text-destructive">{list.error}</p>}
      <ul aria-label={t('SQL 이력')} aria-busy={list.loading} className="flex flex-col">
        {list.items.map((item, index) => (
          <li key={`${item.startTime}-${index}`} className="border-t">
            <button
              type="button"
              className="flex w-full flex-col gap-0.5 px-1 py-1 text-left hover:bg-accent"
              title={t('두 번 누르면 편집기에 넣습니다')}
              onDoubleClick={() => editorInsert?.(item.logSql ?? '')}
            >
              <span className="text-[11px] text-muted-foreground">
                {item.startTime}
                {item.errorLog ? t(' · 오류') : ''}
              </span>
              <span className="line-clamp-2 font-mono break-all">{item.logSql}</span>
            </button>
          </li>
        ))}
        {!list.loading && list.items.length === 0 && <li className="px-1 py-2 text-muted-foreground">{t('이력이 없습니다.')}</li>}
      </ul>
      <Paginator pagination={list.pagination} onChange={list.goPage} />
    </div>
  );
}

/** DB 게시판(기존 SQL 작업 화면의 게시판). 게시판 코드는 서버가 conuid 로 정한다 */
export function DbBoardPanel({ panel }: PanelComponentProps) {
  const conuid = useWorkspace((state) => state.conuid);
  const api = useMemo(() => new BoardApi(`/databases/${encodeURIComponent(conuid)}/board/articles`, conuid), [conuid]);
  return (
    <div className="overflow-auto p-2" style={{ height: panel.height }}>
      <BoardPanel api={api} onNewWindow={(articleId) => openDbBoardWindow(conuid, articleId)} />
    </div>
  );
}
