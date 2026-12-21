import type { ReactNode } from 'react';
import { Database } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader } from '@/common/components/ui/card';
import { cn } from '@/common/utils/cn';

interface AuthLayoutProps {
  title: string;
  description?: ReactNode;
  /** 카드 너비. 기본 sm */
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
  footer?: ReactNode;
}

const WIDTH = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-2xl' } as const;

/** 로그인 전 화면(로그인, 가입, 비밀번호, 설치) 공통 틀 */
export function AuthLayout({ title, description, size = 'sm', children, footer }: AuthLayoutProps) {
  return (
    <div className="flex min-h-full items-center justify-center overflow-auto bg-muted/40 p-4">
      <Card className={cn('w-full', WIDTH[size])}>
        <CardHeader className="items-center text-center">
          <Database className="size-8" aria-hidden="true" />
          <h1 className="text-lg font-semibold leading-none">{title}</h1>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {children}
          {footer && <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">{footer}</div>}
        </CardContent>
      </Card>
    </div>
  );
}

/** 화면 안 알림 문구 */
export function FormAlert({ type, children }: { type: 'error' | 'success' | 'info'; children: ReactNode }) {
  return (
    <p
      role={type === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-md px-3 py-2 text-sm',
        type === 'error' && 'bg-destructive/10 text-destructive',
        type === 'success' && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
        type === 'info' && 'bg-muted text-muted-foreground',
      )}
    >
      {children}
    </p>
  );
}
