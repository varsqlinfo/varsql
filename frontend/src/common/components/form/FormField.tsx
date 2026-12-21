import type { ReactNode } from 'react';
import { Label } from '@/common/components/ui/label';
import { cn } from '@/common/utils/cn';

interface FormFieldProps {
  id: string;
  label: string;
  /** 검사 오류 문구. 있으면 입력 아래에 보여 주고 aria-invalid 로 알린다 */
  error?: string;
  /** 도움말(오류가 없을 때만) */
  hint?: string;
  required?: boolean;
  className?: string;
  /** 입력 요소에 넘길 접근성 속성을 받아 입력 요소를 그린다 */
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
}

/** 라벨 + 입력 + 오류 문구 */
export function FormField({ id, label, error, hint, required, className, children }: FormFieldProps) {
  const messageId = error || hint ? `${id}-message` : undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-destructive" aria-hidden="true"> *</span>}
      </Label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': messageId })}
      {error
        ? <p id={messageId} className="text-xs text-destructive">{error}</p>
        : hint && <p id={messageId} className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
