import type { CompareReport, ObjectStatus, ReportObject } from '../dbCompareReport';
import { ChevronDown, ChevronRight, FileCode2, FileSpreadsheet, FileText, LoaderCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { percent, STATUS_ORDER, STATUS_STYLE } from '../dbCompareReport';

export type ReportFormat = 'html' | 'excel' | 'pdf';

/** 상태 알약(색 점 + 이름. 색만으로 뜻을 전하지 않는다) */
export function StatusPill({ status, className }: { status: ObjectStatus; className?: string }) {
  const style = STATUS_STYLE[status];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap', className)} style={{ background: style.soft, color: style.text }}>
      <span aria-hidden="true" className="size-2 rounded-full" style={{ background: style.color }} />
      {style.label}
    </span>
  );
}

const KIND_CLASS = {
  changed: 'bg-amber-50 dark:bg-amber-950/40',
  missing: 'bg-red-50 dark:bg-red-950/40',
  extra: 'bg-orange-50 dark:bg-orange-950/40',
} as const;

function DiffTable({ object }: { object: ReportObject }) {
  return (
    <table className="w-full table-fixed border-t text-[11px]">
      <thead className="bg-muted/60 text-muted-foreground">
        <tr>
          <th scope="col" className="w-[22%] px-2 py-1 text-left font-medium">{t('항목')}</th>
          <th scope="col" className="w-[24%] px-2 py-1 text-left font-medium">{t('컬럼')}</th>
          <th scope="col" className="px-2 py-1 text-left font-medium">{t('원천')}</th>
          <th scope="col" className="px-2 py-1 text-left font-medium">{t('대상')}</th>
        </tr>
      </thead>
      <tbody>
        {object.rows.map((row, i) => (
          // 같은 항목 / 컬럼이 다시 나올 수 있어 순서를 같이 쓴다
          <tr key={`${row.item}:${row.column}:${i}`} className="border-t">
            <td className="px-2 py-1 text-muted-foreground">{row.item}</td>
            <td className="truncate px-2 py-1 font-mono" title={row.column}>{row.column}</td>
            <td className={cn('px-2 py-1 break-all', KIND_CLASS[row.kind])}>{row.source}</td>
            <td className={cn('px-2 py-1 break-all', KIND_CLASS[row.kind])}>{row.target}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ObjectRow({ object, open, onToggle, onOpen }: { object: ReportObject; open: boolean; onToggle: () => void; onOpen: (name: string) => void }) {
  const expandable = object.rows.length > 0;
  return (
    <li className="border-b last:border-b-0">
      <div className="flex items-start gap-2 px-2 py-1.5">
        <button
          type="button"
          className={cn('mt-0.5 rounded text-muted-foreground hover:text-foreground', !expandable && 'invisible')}
          aria-label={t('{0} 다른 점 {1}', object.name, open ? t('접기') : t('펼치기'))}
          aria-expanded={open}
          onClick={onToggle}
        >
          {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
        </button>
        <StatusPill status={object.status} className="mt-px w-[88px] justify-center" />
        <div className="min-w-0 flex-1">
          <button type="button" className="font-mono text-xs font-semibold text-primary hover:underline" onClick={() => onOpen(object.name)}>
            {object.name}
          </button>
          <p className="text-[11px] text-muted-foreground">{object.summary}</p>
        </div>
      </div>
      {open && expandable && (
        <div className="mx-2 mb-2 overflow-hidden rounded border">
          <DiffTable object={object} />
        </div>
      )}
    </li>
  );
}

const FORMATS: { format: ReportFormat; label: string; icon: typeof FileText }[] = [
  { format: 'html', label: 'HTML', icon: FileCode2 },
  { format: 'excel', label: 'Excel', icon: FileSpreadsheet },
  { format: 'pdf', label: 'PDF', icon: FileText },
];

/** 비교결과: 요약 타일(누르면 거르기) + 비율 막대 + 객체별 결과(펼치면 다른 점 표) */
export function DbCompareResult({ report, onOpen, onDownload, downloading }: {
  report: CompareReport | null;
  onOpen: (name: string) => void;
  onDownload: (format: ReportFormat) => void;
  downloading: ReportFormat | null;
}) {
  const [filter, setFilter] = useState<ObjectStatus | 'all'>('all');
  const [openNames, setOpenNames] = useState<Set<string>>(() => new Set());
  const total = report?.objects.length ?? 0;
  const shown = useMemo(() => (report ? report.objects.filter((object) => filter === 'all' || object.status === filter) : []), [report, filter]);
  const expandable = shown.filter((object) => object.rows.length > 0);
  const allOpen = expandable.length > 0 && expandable.every((object) => openNames.has(object.name));
  const toggle = (name: string) => setOpenNames((prev) => {
    const next = new Set(prev);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    return next;
  });

  return (
    <section aria-label={t('비교결과')} className="flex flex-col rounded-md border">
      <div className="flex flex-wrap items-center gap-2 border-b px-2 py-1.5">
        <h2 className="text-sm font-semibold">{t('비교결과')}</h2>
        <div className="ml-auto flex items-center gap-1" role="group" aria-label={t('결과 다운로드')}>
          <span className="mr-1 text-xs text-muted-foreground">{t('다운로드')}</span>
          {FORMATS.map(({ format, label, icon: Icon }) => (
            <Button key={format} type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={!report || downloading !== null} aria-label={t('{0} 다운로드', label)} onClick={() => onDownload(format)}>
              {downloading === format ? <LoaderCircle className="animate-spin" /> : <Icon />}
              {label}
            </Button>
          ))}
        </div>
      </div>
      {!report
        ? <p className="p-3 text-xs text-muted-foreground">{t('원천 / 대상 DB 를 고르고 [비교] 를 누르세요.')}</p>
        : (
            <div className="flex flex-col gap-2 p-2">
              <p className="text-[11px] text-muted-foreground">
                {t('원천 객체 {0} · 대상 객체 {1} · 비교 {2}', report.sourceTotal, report.targetTotal, total)}
              </p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="group" aria-label={t('결과별 거르기')}>
                {STATUS_ORDER.map((status) => {
                  const style = STATUS_STYLE[status];
                  const active = filter === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${style.label} ${report.counts[status]}`}
                      onClick={() => setFilter(active ? 'all' : status)}
                      className={cn('rounded-md border border-t-4 bg-background px-2 py-1.5 text-left transition-colors hover:bg-muted/50', active && 'ring-2 ring-ring')}
                      style={{ borderTopColor: style.color }}
                    >
                      <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        <span aria-hidden="true" className="size-2 rounded-full" style={{ background: style.color }} />
                        {style.label}
                      </span>
                      <span className="block text-xl leading-tight font-bold">{report.counts[status]}</span>
                      <span className="block text-[10px] text-muted-foreground">{percent(report.counts[status], total)}</span>
                    </button>
                  );
                })}
              </div>
              {total > 0 && (
                <div
                  className="flex h-2 gap-0.5"
                  role="img"
                  aria-label={t('결과 비율: {0}', STATUS_ORDER.map((status) => `${STATUS_STYLE[status].label} ${report.counts[status]}(${percent(report.counts[status], total)})`).join(', '))}
                >
                  {STATUS_ORDER.filter((status) => report.counts[status] > 0).map((status) => (
                    <span
                      key={status}
                      title={`${STATUS_STYLE[status].label} ${report.counts[status]} (${percent(report.counts[status], total)})`}
                      className="rounded-full"
                      style={{ flex: `${report.counts[status]} 1 0`, background: STATUS_STYLE[status].color }}
                    />
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  {filter === 'all' ? t('전체 {0}', shown.length) : `${STATUS_STYLE[filter].label} ${shown.length}`}
                  {filter !== 'all' && (
                    <button type="button" className="ml-2 text-primary hover:underline" onClick={() => setFilter('all')}>{t('전체 보기')}</button>
                  )}
                </span>
                {expandable.length > 0 && (
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => setOpenNames(allOpen ? new Set() : new Set(expandable.map((object) => object.name)))}
                  >
                    {allOpen ? t('모두 접기') : t('모두 펼치기')}
                  </button>
                )}
              </div>
              <ul aria-label={t('객체별 결과')} className="max-h-[420px] overflow-auto rounded border">
                {shown.length === 0
                  ? <li className="p-3 text-xs text-muted-foreground">{t('해당하는 객체가 없습니다.')}</li>
                  : shown.map((object) => <ObjectRow key={object.name} object={object} open={openNames.has(object.name)} onToggle={() => toggle(object.name)} onOpen={onOpen} />)}
              </ul>
            </div>
          )}
    </section>
  );
}
