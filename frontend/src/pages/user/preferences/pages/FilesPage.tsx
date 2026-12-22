import type { UserFile, UserFileDetail, UserFileType } from '../apis';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { Paginator } from '@/common/components/Paginator';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button, buttonVariants } from '@/common/components/ui/button';
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from '@/common/components/ui/table';
import { usePagedList } from '@/common/hooks/usePagedList';
import { useSelection } from '@/common/hooks/useSelection';
import { t } from '@/common/i18n';
import { fileExtension, formatFileSize } from '@/common/utils/format';
import { FormAlert } from '@/layouts/AuthLayout';
import { deleteUserFiles, fetchUserFileDetail, fetchUserFiles, fetchZipEntry, fileDownloadUrl } from '../apis';
import { ALL_DATABASES, ListToolbar } from '../components/ListToolbar';
import { PageTitle } from '../index';

const TITLES: Record<UserFileType, string> = { import: t('가져온 파일'), export: t('내보낸 파일') };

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
  const list = usePagedList((query) => fetchUserFiles(fileType, vconnid, query), [fileType, vconnid]);
  const selection = useSelection(list.items.map((item) => item.fileId));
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
    if (selection.selected.length === 0) {
      toast.error(t('삭제할 파일을 선택하세요.'));
      return;
    }
    if (!await confirmDialog({ title: t('{0} 삭제', title), message: t('선택한 파일 {0}건을 삭제할까요?\n서버에 저장된 파일도 지워지며 되돌릴 수 없습니다.', selection.selected.length), confirmLabel: t('삭제'), destructive: true })) return;
    try {
      await deleteUserFiles(selection.selected);
      if (viewing && selection.isSelected(viewing.file.fileId)) setViewing(null);
      selection.clear();
      list.reload();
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
        <div className="flex min-w-0 flex-col gap-2">
          <ListToolbar
            vconnid={vconnid}
            onVconnidChange={setVconnid}
            keyword={list.keyword}
            onKeywordChange={list.setKeyword}
            onSearch={list.search}
            onDelete={onDelete}
            searchLabel={t('{0} 검색', title)}
          />
          {list.error && <FormAlert type="error">{list.error}</FormAlert>}
          <Table aria-label={t('{0} 목록', title)} aria-busy={list.loading} className="rounded-md border">
            <TableHeader>
              <TableRow>
                <TableHead className="w-8"><input type="checkbox" aria-label={t('전체 선택')} checked={selection.allSelected} onChange={selection.toggleAll} /></TableHead>
                <TableHead>{t('파일 이름')}</TableHead>
                <TableHead className="text-right">{t('크기')}</TableHead>
                <TableHead>{t('등록일')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((item) => (
                <TableRow key={item.fileId} aria-selected={viewing?.file.fileId === item.fileId}>
                  <TableCell><input type="checkbox" aria-label={t('{0} 선택', item.fileName)} checked={selection.isSelected(item.fileId)} onChange={() => selection.toggle(item.fileId)} /></TableCell>
                  <TableCell className="max-w-72">
                    <div className="flex items-center gap-1.5">
                      <a href={fileDownloadUrl(item.fileId)} download className="shrink-0 text-muted-foreground hover:text-foreground" aria-label={t('{0} 내려받기', item.fileName)}>
                        <Download className="size-4" />
                      </a>
                      <button type="button" className="min-w-0 truncate text-left hover:underline" onClick={() => void open(item)}>{item.fileName}</button>
                    </div>
                  </TableCell>
                  <TableCell className="text-right text-xs whitespace-nowrap">{formatFileSize(item.fileSize)}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{item.regDt}</TableCell>
                </TableRow>
              ))}
              {!list.loading && list.items.length === 0 && <TableEmpty colSpan={4}>{t('파일이 없습니다.')}</TableEmpty>}
            </TableBody>
          </Table>
          <Paginator pagination={list.pagination} onChange={list.goPage} />
        </div>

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
