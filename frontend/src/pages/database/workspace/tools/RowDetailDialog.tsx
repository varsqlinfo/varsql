import type { ResultColumn } from '../apis';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';

type Row = Record<string, unknown>;

interface RowDetailDialogProps {
  columns: ResultColumn[];
  rows: Row[];
  /** 처음 볼 행 */
  index: number;
  onClose: () => void;
}

/** 값 표시(객체는 JSON, null 은 표시만) */
function displayValue(value: unknown): string {
  if (value === null || value === undefined) return '(null)';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/**
 * 결과 행 상세 보기(기존 database/extension/detailView 팝업).
 * 한 행의 컬럼 / 값을 세로로 보여 주고 이전 / 다음 행으로 옮겨 간다. 긴 값(LOB 등)도 줄여서 보여 주지 않는다.
 */
export function RowDetailDialog({ columns, rows, index, onClose }: RowDetailDialogProps) {
  const [current, setCurrent] = useState(Math.min(Math.max(index, 0), Math.max(rows.length - 1, 0)));
  useEffect(() => setCurrent(Math.min(Math.max(index, 0), Math.max(rows.length - 1, 0))), [index, rows.length]);
  const row = rows[current] ?? {};
  const move = (step: number) => setCurrent((value) => Math.min(Math.max(value + step, 0), rows.length - 1));

  return (
    <Dialog
      open
      title={t('상세 보기')}
      onClose={onClose}
      className="max-w-3xl"
      footer={(
        <div className="flex w-full items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => move(-1)} disabled={current <= 0} aria-label={t('이전 행')}>
            <ChevronLeft />
            {t('이전')}
          </Button>
          <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">{`${current + 1} / ${rows.length}`}</span>
          <Button size="sm" variant="outline" onClick={() => move(1)} disabled={current >= rows.length - 1} aria-label={t('다음 행')}>
            {t('다음')}
            <ChevronRight />
          </Button>
          <Button size="sm" className="ml-auto" onClick={onClose}>{t('닫기')}</Button>
        </div>
      )}
    >
      <div className="max-h-[60vh] overflow-auto rounded-md border">
        <table className="w-full table-fixed text-xs">
          <thead className="sticky top-0 bg-muted">
            <tr>
              <th scope="col" className="w-48 border-b px-2 py-1.5 text-left font-medium">{t('컬럼')}</th>
              <th scope="col" className="border-b px-2 py-1.5 text-left font-medium">{t('값')}</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((column) => {
              const value = row[column.key];
              return (
                <tr key={column.key} className="border-b last:border-b-0 align-top">
                  <th scope="row" className="px-2 py-1 text-left font-medium break-all">
                    {column.label}
                    {column.dbType && <span className="ml-1 font-normal text-muted-foreground">{column.dbType}</span>}
                  </th>
                  <td className={`px-2 py-1 font-mono break-all whitespace-pre-wrap ${value == null ? 'text-muted-foreground' : ''}`}>{displayValue(value)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
