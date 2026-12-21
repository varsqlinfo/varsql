import type { ReactNode } from 'react';
import { AlertTriangle, LoaderCircle } from 'lucide-react';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';

interface LoadingViewProps {
  /** 기본 '불러오는 중…' */
  label?: string;
  /** 아래 작은 설명(예: DB 이름) */
  detail?: ReactNode;
  /** 작은 영역(편집기 자리 등)용 */
  compact?: boolean;
  className?: string;
}

/** 영역 가운데에 스피너와 문구를 띄우는 로딩 표시 */
export function LoadingView({ label = t('불러오는 중…'), detail, compact, className }: LoadingViewProps) {
  return (
    <div role="status" aria-live="polite" className={cn('flex h-full min-h-24 w-full flex-col items-center justify-center gap-2 text-muted-foreground', className)}>
      <LoaderCircle className={cn('animate-spin text-primary', compact ? 'size-5' : 'size-8')} aria-hidden="true" />
      <p className={cn('font-medium text-foreground/80', compact ? 'text-xs' : 'text-sm')}>{label}</p>
      {detail && <p className="text-xs">{detail}</p>}
    </div>
  );
}

interface ErrorViewProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}

/** 영역 가운데 오류 표시(다시 시도 버튼 선택) */
export function ErrorView({ title = t('불러오지 못했습니다.'), message, onRetry, className }: ErrorViewProps) {
  return (
    <div role="alert" className={cn('flex h-full min-h-24 w-full items-center justify-center p-4', className)}>
      <div className="flex max-w-md flex-col items-center gap-2 rounded-lg border bg-card px-6 py-5 text-center shadow-sm">
        <AlertTriangle className="size-7 text-destructive" aria-hidden="true" />
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs break-all text-muted-foreground">{message}</p>
        {onRetry && <Button size="sm" variant="outline" className="mt-1" onClick={onRetry}>{t('다시 시도')}</Button>}
      </div>
    </div>
  );
}

interface EmptyViewProps {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  className?: string;
}

/** 영역 가운데 빈 상태 안내 */
export function EmptyView({ icon, title, description, className }: EmptyViewProps) {
  return (
    <div className={cn('flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground', className)}>
      {icon && <div className="mb-1 rounded-full bg-muted p-4 [&_svg]:size-8">{icon}</div>}
      <p className="text-sm font-medium text-foreground/80">{title}</p>
      {description && <p className="text-xs">{description}</p>}
    </div>
  );
}
