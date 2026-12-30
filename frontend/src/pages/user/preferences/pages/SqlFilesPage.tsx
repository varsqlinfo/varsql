import type { GridFieldOption } from '@daracl/grid-react';
import type { SqlFileDetail, SqlFileItem } from '../apis';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { t } from '@/common/i18n';
import { deleteSqlFiles, fetchSqlFile, fetchSqlFiles } from '../apis';
import { ALL_DATABASES, useDatabaseDropdown } from '../components/ListToolbar';
import { PageTitle } from '../index';

const FIELDS: GridFieldOption[] = [
  { name: 'sqlTitle', label: t('파일 이름'), width: 230 },
  { name: 'vname', label: 'DB', width: 130 },
  { name: 'regDt', label: t('등록일'), width: 140 },
];

/** SQL 작업 화면에서 저장한 SQL 파일(기존 preferences/sqlFile.jsp) */
export default function SqlFilesPage() {
  const [vconnid, setVconnid] = useState(ALL_DATABASES);
  const gridRef = useRef<ListGridHandle>(null);
  const [detail, setDetail] = useState<SqlFileDetail | null>(null);
  const database = useDatabaseDropdown(vconnid, setVconnid);
  const load = useCallback((query: PageQuery) => fetchSqlFiles(vconnid, query), [vconnid]);

  const open = async (item: SqlFileItem) => {
    try {
      setDetail(await fetchSqlFile(item.sqlId));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const onDelete = async () => {
    const ids = (gridRef.current?.checkedItems<SqlFileItem>() ?? []).map((item) => item.sqlId);
    if (ids.length === 0) {
      toast.error(t('삭제할 파일을 선택하세요.'));
      return;
    }
    if (!await confirmDialog({ title: t('SQL 파일 삭제'), message: t('선택한 SQL 파일 {0}건을 삭제할까요?\n삭제한 파일은 되돌릴 수 없습니다.', ids.length), confirmLabel: t('삭제'), destructive: true })) return;
    try {
      await deleteSqlFiles(ids);
      if (detail && ids.includes(detail.sqlId)) setDetail(null);
      gridRef.current?.clearChecked();
      gridRef.current?.reload();
      toast.success(t('삭제했습니다.'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <section>
      <PageTitle>{t('SQL 파일')}</PageTitle>
      <div className="grid gap-5 xl:grid-cols-2">
        <ListGrid<SqlFileItem>
          ref={gridRef}
          label={t('SQL 파일 목록')}
          fields={FIELDS}
          load={load}
          deps={[vconnid]}
          dropdowns={[database]}
          searchPlaceholder={t('검색어')}
          buttons={[{ name: 'delete', label: t('삭제'), icon: 'delete', onClick: () => void onDelete() }]}
          checkbox
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          height={adminGridHeight()}
          rowIdField="sqlId"
          onRowClick={(item) => void open(item)}
          rowClickFields={['sqlTitle']}
        />
        <section aria-label={t('SQL 파일 내용')} className="flex min-w-0 flex-col gap-2 rounded-md border p-4">
          {detail
            ? (
                <>
                  <h2 className="text-base font-semibold break-all">{detail.sqlTitle}</h2>
                  <LazyCodeViewer label={t('{0} 내용', detail.sqlTitle)} value={detail.sqlCont ?? ''} language="sql" className="h-[480px] overflow-hidden rounded border" />
                </>
              )
            : <p className="text-sm text-muted-foreground">{t('파일을 선택하세요.')}</p>}
        </section>
      </div>
    </section>
  );
}
