import type { TextareaHTMLAttributes } from 'react';
import { cn } from '@/common/utils/cn';

/** 여러 줄 입력(shadcn 입력 모양) */
export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'flex min-h-16 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 read-only:bg-muted/40 aria-invalid:border-destructive',
        className,
      )}
      {...props}
    />
  );
}
