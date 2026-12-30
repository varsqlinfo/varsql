import type { GridFieldOption } from '@daracl/grid-react';
import type { UserFile, UserFileDetail, UserFileType } from '../apis';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { Download } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button, buttonVariants } from '@/common/components/ui/button';
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from '@/common/components/ui/table';
import { t } from '@/common/i18n';
import { fileExtension, formatFileSize } from '@/common/utils/format';
import { downloadUrl } from '@/http/download';
import { deleteUserFiles, fetchUserFileDetail, fetchUserFiles, fetchZipEntry, fileDownloadUrl } from '../apis';
import { ALL_DATABASES, useDatabaseDropdown } from '../components/ListToolbar';
import { PageTitle } from '../index';

const TITLES: Record<UserFileType, string> = { import: t('가져온 파일'), export: t('내보낸 파일') };

/** 목록 한 행(크기 글자, 내려받기 버튼 글자를 더한 것) */
type FileRow = UserFile & { sizeText: string; download: string };

const FIELDS: GridFieldOption[] = [
  { name: 'fileName', label: t('파일 이름'), width: 220 },
  { name: 'download', label: t('파일'), width: 84, renderer: { type: 'button' } },
  { name: 'sizeText', label: t('크기'), width: 80, align: 'right' },
  { name: 'regDt', label: t('등록일'), width: 140 },
];

interface Viewing {
  file: UserFile;
  detail: UserFileDetail;
  /** zip 안에서 연 항목 */
  entryName?: string;
  content: string;
}

/** 가져오기 / 내보내기에 쓴 파일(기존 preferences/fileImportList.jsp, fileExportList.jsp) */
export default function FilesPage({ fileType }: { fileType: UserFileType }) {
  const [vconnid, setVconnid] = useState(ALL_DATABASES);
  const gridRef = useRef<ListGridHandle>(null);
  const database = useDatabaseDropdown(vconnid, setVconnid);
  const load = useCallback(async (query: PageQuery) => {
    const result = await fetchUserFiles(fileType, vconnid, query);
    return { ...result, list: result.list.map((item): FileRow => ({ ...item, sizeText: formatFileSize(item.fileSize), download: t('내려받기') })) };
  }, [fileType, vconnid]);
  const [viewing, setViewing] = useState<Viewing | null>(null);
  const title = TITLES[fileType];

  const open = async (file: UserFile) => {
    try {
      const detail = await fetchUserFileDetail(file.fileId);
      setViewing({ file, detail, content: detail.kind === 'text' ? detail.content : '' });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const openEntry = async (entryName: string) => {
    if (!viewing) return;
    try {
      const content = await fetchZipEntry(viewing.file.fileId, entryName);
      setViewing({ ...viewing, entryName, content });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const onDelete = async () => {
    const ids = (gridRef.current?.checkedItems<FileRow>() ?? []).map((item) => item.fileId);
    if (ids.length === 0) {
      toast.error(t('삭제할 파일을 선택하세요.'));
      return;
    }
    if (!await confirmDialog({ title: t('{0} 삭제', title), message: t('선택한 파일 {0}건을 삭제할까요?\n서버에 저장된 파일도 지워지며 되돌릴 수 없습니다.', ids.length), confirmLabel: t('삭제'), destructive: true })) return;
    try {
      await deleteUserFiles(ids);
      if (viewing && ids.includes(viewing.file.fileId)) setViewing(null);
      gridRef.current?.clearChecked();
      gridRef.current?.reload();
      toast.success(t('삭제했습니다.'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const viewerExt = viewing ? fileExtension(viewing.entryName ?? viewing.file.fileName) : '';

  return (
    <section>
      <PageTitle>{title}</PageTitle>
      <div className="grid gap-5 xl:grid-cols-2">
        <ListGrid<FileRow>
          ref={gridRef}
          label={t('{0} 목록', title)}
          fields={FIELDS}
          load={load}
          deps={[fileType, vconnid]}
          dropdowns={[database]}
          searchPlaceholder={t('검색어')}
          buttons={[{ name: 'delete', label: t('삭제'), icon: 'delete', onClick: () => void onDelete() }]}
          checkbox
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          height={adminGridHeight()}
          rowIdField="fileId"
          onRowClick={(item) => void open(item)}
          rowClickFields={['fileName']}
          onCellButton={(_name, item) => downloadUrl(fileDownloadUrl(item.fileId))}
        />

        <section aria-label={t('파일 내용')} className="flex min-w-0 flex-col gap-2 rounded-md border p-4">
          {viewing
            ? (
                <>
                  <div className="flex items-center gap-2">
                    <h2 className="mr-auto min-w-0 truncate text-base font-semibold">{viewing.file.fileName}</h2>
                    <a href={fileDownloadUrl(viewing.file.fileId)} download className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                      <Download />
                      {t('내려받기')}
                    </a>
                  </div>
                  {viewing.detail.kind === 'zip' && (
                    <Table aria-label={t('압축 파일 항목')} className="rounded-md border">
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('파일 이름')}</TableHead>
                          <TableHead className="text-right">{t('크기')}</TableHead>
                          <TableHead className="text-right">{t('압축 크기')}</TableHead>
                          <TableHead>{t('수정일')}</TableHead>
                          <TableHead className="w-14" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {viewing.detail.entries.map((entry) => (
                          <TableRow key={entry.fileName} aria-selected={viewing.entryName === entry.fileName}>
                            <TableCell className="max-w-56 truncate text-xs">{entry.fileName}</TableCell>
                            <TableCell className="text-right text-xs">{formatFileSize(entry.fileSize)}</TableCell>
                            <TableCell className="text-right text-xs">{formatFileSize(entry.compressFileSize)}</TableCell>
                            <TableCell className="text-xs whitespace-nowrap">{entry.updDt}</TableCell>
                            <TableCell>
                              <Button variant="ghost" size="sm" aria-label={t('{0} 보기', entry.fileName)} onClick={() => void openEntry(entry.fileName)}>{t('보기')}</Button>
                            </TableCell>
                          </TableRow>
                        ))}
                        {viewing.detail.entries.length === 0 && <TableEmpty colSpan={5} />}
                      </TableBody>
                    </Table>
                  )}
                  {viewing.detail.kind === 'text' && viewing.detail.lineCount != null && viewing.detail.lineCount >= 5000 && (
                    <p className="text-xs text-muted-foreground">{t('앞의 5000줄만 보여 줍니다.')}</p>
                  )}
                  {viewing.detail.kind === 'text' && viewing.detail.binary && (
                    <p className="text-sm text-muted-foreground">{t('미리 볼 수 없는 파일입니다. 내려받아 확인하세요.')}</p>
                  )}
                  {((viewing.detail.kind === 'text' && !viewing.detail.binary) || viewing.entryName) && (
                    <LazyCodeViewer
                      label={t('{0} 내용', viewing.entryName ?? viewing.file.fileName)}
                      value={viewing.content}
                      language={viewerExt}
                      className="h-[420px] overflow-hidden rounded border"
                    />
                  )}
                </>
              )
            : <p className="text-sm text-muted-foreground">{t('파일을 선택하세요.')}</p>}
        </section>
      </div>
    </section>
  );
}
