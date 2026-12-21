import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from '@/common/components/ui/table';
import { t } from '@/common/i18n';

/** 값 표시(객체 / 배열은 JSON) */
export function displayValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  return String(value);
}

/** 하위 표로 펼칠 값(일반 객체) */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 하위 객체 값: 이름 / 값 표를 칸 안에 넣는다(기존 appEnv.jsp 와 같음) */
function NestedTable({ data, depth }: { data: Record<string, unknown>; depth: number }) {
  const entries = Object.entries(data);
  if (entries.length === 0) return <span className="text-muted-foreground">{t('(비어 있음)')}</span>;
  return (
    <table className="w-full table-fixed border-collapse text-xs">
      <tbody>
        {entries.map(([key, value]) => (
          <tr key={key} className="border-b last:border-b-0 even:bg-muted/40">
            <th scope="row" className="w-48 truncate border-r px-2 py-1 text-left align-top font-mono font-normal text-muted-foreground" title={key}>{key}</th>
            <td className="px-2 py-1 align-top font-mono break-all whitespace-pre-wrap">
              <ValueCell value={value} depth={depth + 1} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ValueCell({ value, depth }: { value: unknown; depth: number }) {
  // 너무 깊으면 JSON 으로
  if (isPlainObject(value) && depth < 4) {
    return (
      <div className="overflow-hidden rounded border bg-background">
        <NestedTable data={value} depth={depth} />
      </div>
    );
  }
  return <>{displayValue(value)}</>;
}

/** 이름 / 값 표(환경 정보 등). 값이 객체면 칸 안에 하위 표로 펼친다 */
export function KeyValueTable({ label, data }: { label: string; data: Record<string, unknown> | null }) {
  const entries = Object.entries(data ?? {});
  return (
    <Table aria-label={label} className="table-fixed rounded-md border">
      <TableHeader>
        <TableRow>
          <TableHead className="w-64">{t('이름')}</TableHead>
          <TableHead>{t('값')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map(([key, value]) => (
          <TableRow key={key}>
            <TableCell className="truncate align-top font-mono text-xs font-medium" title={key}>{key}</TableCell>
            <TableCell className="font-mono text-xs break-all whitespace-pre-wrap">
              <ValueCell value={value} depth={0} />
            </TableCell>
          </TableRow>
        ))}
        {entries.length === 0 && <TableEmpty colSpan={2} />}
      </TableBody>
    </Table>
  );
}
