import type { SqlParamRow } from '../sqlTabs';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Textarea } from '@/common/components/ui/textarea';
import { t } from '@/common/i18n';
import { newParamRow } from '../sqlTabs';

interface SqlParamPanelProps {
  rows: SqlParamRow[];
  onChange: (rows: SqlParamRow[]) => void;
}

/** 값 입력 칸 id(실행할 때 빠진 파라미터로 초점을 옮긴다) */
export function paramValueId(rowId: string): string {
  return `sql-param-value-${rowId}`;
}

/** SQL 파라미터(#{이름}, {{if 조건}} 변수 값). 기존 SQL 화면의 파라미터 영역 */
export function SqlParamPanel({ rows, onChange }: SqlParamPanelProps) {
  const update = (id: string, patch: Partial<SqlParamRow>) => onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  return (
    <section aria-label={t('SQL 파라미터')} className="flex h-full w-80 shrink-0 flex-col border-l">
      {/* 기존 화면과 같이 Key | Value | + 머리글, 한 줄에 키와 값 */}
      <div className="flex h-8 shrink-0 items-center gap-1 border-b bg-muted/40 px-2 text-xs font-medium">
        <span className="w-24 shrink-0">Key</span>
        <span className="min-w-0 flex-1" title={t('저장 글자 수 제한: 2000')}>{t('Value (최대 2000자)')}</span>
        <Button variant="ghost" size="icon" className="size-6 shrink-0" aria-label={t('파라미터 추가')} title={t('파라미터 추가')} onClick={() => onChange([...rows, newParamRow()])}>
          <Plus />
        </Button>
      </div>
      <ul className="min-h-0 flex-1 overflow-auto p-1">
        {rows.map((row, index) => (
          <li key={row.id} className="flex items-start gap-1 border-b border-border/60 py-1 last:border-b-0">
            <Input aria-label={t('파라미터 {0} 이름', index + 1)} placeholder={t('이름')} className="h-7 w-24 shrink-0 px-1.5 font-mono text-xs" value={row.key} onChange={(e) => update(row.id, { key: e.target.value })} />
            <Textarea
              id={paramValueId(row.id)}
              aria-label={t('{0} 값', row.key.trim() || t('파라미터 {0}', index + 1))}
              placeholder={t('값')}
              rows={1}
              maxLength={2000}
              className="h-7 min-h-7 min-w-0 flex-1 resize-y px-1.5 py-1 font-mono text-xs"
              value={row.value}
              onChange={(e) => update(row.id, { value: e.target.value })}
            />
            <Button
              variant="ghost"
              size="icon"
              className="size-7 shrink-0"
              aria-label={t('{0} 빼기', row.key.trim() || t('파라미터 {0}', index + 1))}
              onClick={() => {
                const next = rows.filter((item) => item.id !== row.id);
                onChange(next.length > 0 ? next : [newParamRow()]);
              }}
            >
              <Minus />
            </Button>
          </li>
        ))}
      </ul>
      <p className="shrink-0 border-t px-2 py-1 text-[11px] text-muted-foreground">{t('SQL 의 #{이름} 과 {{if 조건}} 변수에 넣을 값')}</p>
    </section>
  );
}
