import type { SqlFileDetail, SqlFileItem } from '../apis';
import { useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { Paginator } from '@/common/components/Paginator';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from '@/common/components/ui/table';
import { usePagedList } from '@/common/hooks/usePagedList';
import { useSelection } from '@/common/hooks/useSelection';
import { t } from '@/common/i18n';
import { FormAlert } from '@/layouts/AuthLayout';
import { deleteSqlFiles, fetchSqlFile, fetchSqlFiles } from '../apis';
import { ALL_DATABASES, ListToolbar } from '../components/ListToolbar';
import { PageTitle } from '../index';

/** SQL 작업 화면에서 저장한 SQL 파일(기존 preferences/sqlFile.jsp) */
export default function SqlFilesPage() {
  const [vconnid, setVconnid] = useState(ALL_DATABASES);
  const list = usePagedList((query) => fetchSqlFiles(vconnid, query), [vconnid]);
  const selection = useSelection(list.items.map((item) => item.sqlId));
  const [detail, setDetail] = useState<SqlFileDetail | null>(null);

  const open = async (item: SqlFileItem) => {
    try {
      setDetail(await fetchSqlFile(item.sqlId));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const onDelete = async () => {
    if (selection.selected.length === 0) {
      toast.error(t('삭제할 파일을 선택하세요.'));
      return;
    }
    if (!await confirmDialog({ title: t('SQL 파일 삭제'), message: t('선택한 SQL 파일 {0}건을 삭제할까요?\n삭제한 파일은 되돌릴 수 없습니다.', selection.selected.length), confirmLabel: t('삭제'), destructive: true })) return;
    try {
      await deleteSqlFiles(selection.selected);
      if (detail && selection.isSelected(detail.sqlId)) setDetail(null);
      selection.clear();
      list.reload();
      toast.success(t('삭제했습니다.'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <section>
      <PageTitle>{t('SQL 파일')}</PageTitle>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <ListToolbar
            vconnid={vconnid}
            onVconnidChange={setVconnid}
            keyword={list.keyword}
            onKeywordChange={list.setKeyword}
            onSearch={list.search}
            onDelete={onDelete}
            searchLabel={t('SQL 파일 검색')}
          />
          {list.error && <FormAlert type="error">{list.error}</FormAlert>}
          <Table aria-label={t('SQL 파일 목록')} aria-busy={list.loading} className="rounded-md border">
            <TableHeader>
              <TableRow>
                <TableHead className="w-8"><input type="checkbox" aria-label={t('전체 선택')} checked={selection.allSelected} onChange={selection.toggleAll} /></TableHead>
                <TableHead>{t('파일 이름')}</TableHead>
                <TableHead>DB</TableHead>
                <TableHead>{t('등록일')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((item) => (
                <TableRow key={item.sqlId} aria-selected={detail?.sqlId === item.sqlId}>
                  <TableCell><input type="checkbox" aria-label={t('{0} 선택', item.sqlTitle)} checked={selection.isSelected(item.sqlId)} onChange={() => selection.toggle(item.sqlId)} /></TableCell>
                  <TableCell className="max-w-64">
                    <button type="button" className="block max-w-full truncate text-left hover:underline" onClick={() => void open(item)}>{item.sqlTitle}</button>
                  </TableCell>
                  <TableCell className="text-xs">{item.vname}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{item.regDt}</TableCell>
                </TableRow>
              ))}
              {!list.loading && list.items.length === 0 && <TableEmpty colSpan={4}>{t('SQL 파일이 없습니다.')}</TableEmpty>}
            </TableBody>
          </Table>
          <Paginator pagination={list.pagination} onChange={list.goPage} />
        </div>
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
