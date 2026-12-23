import type { ExecutionHistory, ManagedDatabase } from './apis';
import type { PageQuery, PageResult } from '@/common/hooks/usePagedList';
import { useEffect, useState } from 'react';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { RUN_STATUS_TONES, statusCell } from '@/common/components/grid/status';
import { Dialog } from '@/common/components/ui/dialog';
import { Select } from '@/common/components/ui/select';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { getContextUrl } from '@/common/utils/context-path';
import { downloadUrl } from '@/http/download';
import { fetchDatabaseOptions } from './apis';

/** 매니저가 맡은 DB 목록(한 번 불러 둔다) */
export function useDatabaseOptions() {
  const [databases, setDatabases] = useState<ManagedDatabase[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    fetchDatabaseOptions()
      .then(setDatabases)
      .catch(() => setDatabases([]))
      .finally(() => setLoaded(true));
  }, []);
  return { databases, loaded };
}

/** DB 고르기 */
export function DatabaseSelect({ id, label = 'DB', databases, value, onChange, className, placeholder = t('선택') }: {
  id: string;
  label?: string;
  databases: ManagedDatabase[];
  value: string;
  onChange: (vconnid: string) => void;
  className?: string;
  placeholder?: string;
}) {
  return (
    <label htmlFor={id} className={cn('flex items-center gap-1.5 text-sm', className)}>
      <span className="shrink-0 font-medium">{label}</span>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="min-w-40">
        <option value="">{placeholder}</option>
        {databases.map((db) => <option key={db.vconnid} value={db.vconnid}>{db.vname}</option>)}
      </Select>
    </label>
  );
}

/** 실행 상태 표시 */
export function StatusBadge({ status }: { status: string | null | undefined }) {
  const value = (status ?? '').toLowerCase();
  const tone = ['success', 'complete', 'completed', 'normal'].includes(value)
    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
    : ['fail', 'failed', 'error'].includes(value)
        ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'
        : 'bg-muted text-muted-foreground';
  return <span className={cn('rounded px-1.5 py-0.5 text-xs', tone)}>{status || '-'}</span>;
}

const HISTORY_FIELDS = [
  { name: 'startTime', label: t('시작'), width: 140 },
  { name: 'endTime', label: t('종료'), width: 140 },
  { name: 'runTime', label: t('시간(ms)'), width: 70, align: 'right' as const },
  { name: 'resultCount', label: t('결과'), width: 60, align: 'right' as const },
  { name: 'failCount', label: t('실패'), width: 50, align: 'right' as const },
  { name: 'status', label: t('상태'), width: 90, cellClassName: statusCell(RUN_STATUS_TONES, 'neutral') },
  { name: 'message', label: t('메시지'), width: 220 },
];

const DOWNLOAD_FIELD = { name: 'download', label: t('파일'), width: 80, renderer: { type: 'button' } };

function completed(item: ExecutionHistory) {
  return String(item.status).toUpperCase() === 'COMPLETED';
}

/** 실행 이력 grid. 줄을 누르면 메시지 전체를 본다 */
/** downloadable: 백업 이력처럼 결과 파일을 내려받을 수 있을 때 */
export function HistoryTable({ load, deps, downloadable = false }: { load: (query: PageQuery) => Promise<PageResult<ExecutionHistory>>; deps: unknown[]; downloadable?: boolean }) {
  const [open, setOpen] = useState<ExecutionHistory | null>(null);
  const fields = downloadable ? [...HISTORY_FIELDS, DOWNLOAD_FIELD] : HISTORY_FIELDS;
  const loadRows = async (query: PageQuery) => {
    const result = await load(query);
    return { ...result, list: result.list.map((item) => ({ ...item, download: completed(item) ? t('내려받기') : '-' })) };
  };
  return (
    <>
      <ListGrid<ExecutionHistory>
        label={t('실행 이력')}
        fields={fields}
        load={loadRows}
        deps={deps}
        pageSize={15}
        rowIdField="histSeq"
        height={360}
        onRowClick={(item) => item.message && setOpen(item)}
        rowClickFields={['message']}
        onCellButton={(_name, item) => {
          if (completed(item)) downloadUrl(getContextUrl(`/api/manager/backup-files/${item.histSeq}/download`));
        }}
      />
      <Dialog open={open !== null} title={t('실행 메시지')} onClose={() => setOpen(null)} className="max-w-3xl">
        <pre className="max-h-[60vh] overflow-auto rounded bg-muted p-3 text-xs whitespace-pre-wrap">{open?.message}</pre>
      </Dialog>
    </>
  );
}
