import type { Pagination } from '@/http/api-result';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';

/** 한 번에 보여 줄 페이지 번호 수 */
const PAGE_LINKS = 10;

/** 보여 줄 페이지 번호 목록(현재 페이지가 속한 10개 묶음) */
export function pageNumbers(page: number, totalPages: number): number[] {
  if (totalPages < 1) return [];
  const start = Math.floor((page - 1) / PAGE_LINKS) * PAGE_LINKS + 1;
  const end = Math.min(start + PAGE_LINKS - 1, totalPages);
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

interface PaginatorProps {
  pagination: Pagination | null;
  onChange: (page: number) => void;
  className?: string;
}

/** 목록 페이지 이동(기존 page-navigation 컴포넌트) */
export function Paginator({ pagination, onChange, className }: PaginatorProps) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages } = pagination;
  return (
    <nav aria-label={t('페이지')} className={cn('flex items-center justify-center gap-0.5', className)}>
      <Button variant="ghost" size="icon" aria-label={t('이전 페이지')} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft />
      </Button>
      {pageNumbers(page, totalPages).map((number) => (
        <Button
          key={number}
          variant={number === page ? 'outline' : 'ghost'}
          size="icon"
          aria-current={number === page ? 'page' : undefined}
          onClick={() => onChange(number)}
        >
          {number}
        </Button>
      ))}
      <Button variant="ghost" size="icon" aria-label={t('다음 페이지')} disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        <ChevronRight />
      </Button>
    </nav>
  );
}
