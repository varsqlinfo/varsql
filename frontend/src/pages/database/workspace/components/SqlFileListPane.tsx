import type { SqlFileSummary } from '../sqlFileApis';
import { FileText, Pencil, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { Input } from '@/common/components/ui/input';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { fetchSqlFileList } from '../sqlFileApis';
import { useSqlTabs } from '../sqlTabs';

interface SqlFileListPaneProps {
  conuid: string;
  onRename: (file: SqlFileSummary) => void;
}

/** 저장한 SQL 파일 목록(편집기 왼쪽 세로 줄의 File, 기존 varsql-file-save-list): 검색, 열기, 이름 바꾸기, 삭제 */
export function SqlFileListPane({ conuid, onRename }: SqlFileListPaneProps) {
  const openFile = useSqlTabs((state) => state.openFile);
  const deleteFile = useSqlTabs((state) => state.deleteFile);
  const activeId = useSqlTabs((state) => state.activeId);
  // 새 파일 / 이름 바꾸기 / 닫기가 있으면 목록도 다시 읽도록 탭 상태를 묶어 둔다
  const tabKey = useSqlTabs((state) => state.tabs.map((tab) => `${tab.sqlId}:${tab.sqlTitle}`).join('\n'));
  const [keyword, setKeyword] = useState('');
  const [files, setFiles] = useState<SqlFileSummary[] | null>(null);

  const load = useCallback(async () => {
    try {
      setFiles(await fetchSqlFileList(conuid, ''));
    } catch (e) {
      toast.error((e as Error).message);
      setFiles([]);
    }
  }, [conuid]);

  useEffect(() => {
    void load();
  }, [load, tabKey]);

  // 기존과 같이 입력하는 대로 이름으로 거른다
  const shown = useMemo(() => {
    const text = keyword.trim().toLowerCase();
    return (files ?? []).filter((file) => !text || file.sqlTitle.toLowerCase().includes(text));
  }, [files, keyword]);

  const open = (file: SqlFileSummary) => {
    openFile(file.sqlId).catch((e: Error) => toast.error(e.message));
  };

  const remove = async (file: SqlFileSummary) => {
    if (!await confirmDialog({ title: t('SQL 파일 삭제'), message: t('\'{0}\' 파일을 삭제할까요?\n삭제하면 되돌릴 수 없습니다.', file.sqlTitle), confirmLabel: t('삭제'), destructive: true })) return;
    try {
      await deleteFile(file.sqlId);
      toast.success(t('삭제했습니다.'));
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <aside aria-label={t('SQL 파일 목록')} className="flex w-44 shrink-0 flex-col border-r">
      <div className="shrink-0 p-1">
        <Input aria-label={t('SQL 파일 검색')} placeholder={t('파일 이름')} value={keyword} onChange={(e) => setKeyword(e.target.value)} className="h-7 text-xs" />
      </div>
      <ul aria-label={t('SQL 파일')} aria-busy={files == null} className="min-h-0 flex-1 overflow-auto text-xs">
        {shown.map((file) => (
          <li key={file.sqlId} className={cn('group flex items-center', file.sqlId === activeId && 'bg-accent')}>
            <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 px-2 py-1 text-left hover:bg-muted" title={file.sqlTitle} onClick={() => open(file)}>
              <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">{file.sqlTitle}</span>
            </button>
            <button type="button" className="hidden shrink-0 rounded p-1 text-muted-foreground hover:text-foreground group-focus-within:block group-hover:block" aria-label={t('{0} 이름 바꾸기', file.sqlTitle)} title={t('이름 바꾸기')} onClick={() => onRename(file)}>
              <Pencil className="size-3.5" />
            </button>
            <button type="button" className="hidden shrink-0 rounded p-1 text-muted-foreground hover:text-destructive group-focus-within:block group-hover:block" aria-label={t('{0} 삭제', file.sqlTitle)} title={t('삭제')} onClick={() => void remove(file)}>
              <Trash2 className="size-3.5" />
            </button>
          </li>
        ))}
        {files != null && shown.length === 0 && <li className="px-2 py-4 text-center text-muted-foreground">{files.length === 0 ? t('저장한 SQL 파일이 없습니다.') : t('검색 결과가 없습니다.')}</li>}
      </ul>
    </aside>
  );
}
