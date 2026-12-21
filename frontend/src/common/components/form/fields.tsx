import type { InputHTMLAttributes, ReactNode } from 'react';
import { FormField } from '@/common/components/form/FormField';
import { Input } from '@/common/components/ui/input';
import { Select } from '@/common/components/ui/select';
import { Textarea } from '@/common/components/ui/textarea';
import { cn } from '@/common/utils/cn';

interface BaseFieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
}

type TextFieldProps = BaseFieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'value' | 'onChange' | 'className'> & {
  value: string;
  onChange: (value: string) => void;
};

/** 글자 입력 */
export function TextField({ id, label, error, hint, required, className, value, onChange, ...input }: TextFieldProps) {
  return (
    <FormField id={id} label={label} error={error} hint={hint} required={required} className={className}>
      {(props) => <Input {...props} {...input} required={required} value={value} onChange={(e) => onChange(e.target.value)} />}
    </FormField>
  );
}

type NumberFieldProps = BaseFieldProps & {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
};

/** 숫자 입력(빈 값은 0) */
export function NumberField({ id, label, error, hint, required, className, value, onChange, min, max }: NumberFieldProps) {
  return (
    <FormField id={id} label={label} error={error} hint={hint} required={required} className={className}>
      {(props) => (
        <Input
          {...props}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          required={required}
          value={Number.isFinite(value) ? String(value) : ''}
          onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
        />
      )}
    </FormField>
  );
}

type TextareaFieldProps = BaseFieldProps & {
  value: string;
  onChange: (value: string) => void;
  rows?: number;
};

export function TextareaField({ id, label, error, hint, required, className, value, onChange, rows = 3 }: TextareaFieldProps) {
  return (
    <FormField id={id} label={label} error={error} hint={hint} required={required} className={className}>
      {(props) => <Textarea {...props} rows={rows} required={required} value={value} onChange={(e) => onChange(e.target.value)} />}
    </FormField>
  );
}

type SelectFieldProps = BaseFieldProps & {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
};

export function SelectField({ id, label, error, hint, required, className, value, onChange, children, disabled }: SelectFieldProps) {
  return (
    <FormField id={id} label={label} error={error} hint={hint} required={required} className={className}>
      {(props) => <Select {...props} required={required} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)}>{children}</Select>}
    </FormField>
  );
}

/** Y / N 값 체크 상자 */
export function YnCheckbox({ id, label, value, onChange, hint, className }: { id: string; label: string; value: string; onChange: (value: 'Y' | 'N') => void; hint?: string; className?: string }) {
  return (
    <div className={cn('flex items-start gap-2', className)}>
      <input id={id} type="checkbox" className="mt-0.5 size-4" checked={value === 'Y'} onChange={(e) => onChange(e.target.checked ? 'Y' : 'N')} aria-describedby={hint ? `${id}-hint` : undefined} />
      <div className="text-sm">
        <label htmlFor={id}>{label}</label>
        {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}
