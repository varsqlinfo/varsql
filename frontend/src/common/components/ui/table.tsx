import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';

/** 목록 표(shadcn Table 구성) */
export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="relative w-full overflow-auto">
      <table className={cn('w-full caption-bottom text-sm', className)} {...props} />
    </div>
  );
}

export function TableHeader({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn('[&_tr]:border-b', className)} {...props} />;
}

export function TableBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
}

export function TableRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn('border-b transition-colors hover:bg-muted/50 aria-selected:bg-muted', className)} {...props} />;
}

export function TableHead({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={cn('h-8 px-2 text-left align-middle text-xs font-medium whitespace-nowrap text-muted-foreground', className)} {...props} />;
}

export function TableCell({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('px-2 py-1.5 align-middle', className)} {...props} />;
}

/** 데이터가 없을 때의 한 줄 */
export function TableEmpty({ colSpan, children = t('데이터가 없습니다.') }: { colSpan: number; children?: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-6 text-center text-sm text-muted-foreground">{children}</td>
    </tr>
  );
}
