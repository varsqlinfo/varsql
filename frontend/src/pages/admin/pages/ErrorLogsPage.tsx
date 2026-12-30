import type { ErrorLog, ErrorLogCategory } from '../apis';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { useState } from 'react';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { t } from '@/common/i18n';
import { fetchErrorLogs } from '../apis';

const CATEGORIES = [{ value: 'title', label: t('오류 메시지') }, { value: 'cont', label: t('오류 내용') }, { value: 'type', label: t('오류 종류') }, { value: 'server', label: t('서버') }];

const GRID_FIELDS = [
  { name: 'excpTitle', label: t('오류 메시지'), width: 300 },
  { name: 'serverId', label: t('서버'), width: 120 },
  { name: 'excpType', label: t('오류 종류'), width: 220 },
  { name: 'regDt', label: t('발생 시각'), width: 140 },
];

/** 서버 오류 로그(기존 admin/errorlogMgmt.jsp) */
export default function ErrorLogsPage() {
  const [category, setCategory] = useState<ErrorLogCategory>('title');
  const [detail, setDetail] = useState<ErrorLog | null>(null);
  const load = (query: PageQuery) => fetchErrorLogs(query, category);

  return (
    <section>
      <PageHeader title={t('에러 로그')} />
      {/* 왼쪽 목록, 오른쪽 상세(기존 errorlogMgmt.jsp 의 좌우 배치). 좁은 화면에서는 위아래 */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <ListGrid<ErrorLog>
          label={t('오류 로그')}
          fields={GRID_FIELDS}
          load={load}
          dropdowns={[{ name: 'category', label: t('검색 구분'), width: 120, options: CATEGORIES, value: category, onChange: (value) => setCategory(value as ErrorLogCategory) }]}
          searchPlaceholder={t('검색어')}
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          height={adminGridHeight({ scrollX: true })}
          pageSizes={[ADMIN_PAGE_SIZE, 50, 100]}
          rowIdField="excpId"
          onRowClick={setDetail}
          rowClickFields={['excpTitle']}
        />
        <section aria-label={t('오류 상세')} className="min-w-0 rounded-md border p-4 lg:sticky lg:top-0">
          {detail
            ? (
                <>
                  <h2 className="mb-2 text-base font-semibold break-all">{detail.excpTitle}</h2>
                  <p className="mb-2 text-xs text-muted-foreground">{[detail.serverId, detail.excpType, detail.regDt].filter(Boolean).join(' · ')}</p>
                  <pre className="max-h-[calc(100vh-16rem)] overflow-auto rounded bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{detail.excpCont}</pre>
                </>
              )
            : <p className="text-sm text-muted-foreground">{t('오류를 선택하면 내용을 보여 줍니다.')}</p>}
        </section>
      </div>
    </section>
  );
}
