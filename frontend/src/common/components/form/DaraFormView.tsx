import type { FormField } from '@daracl/form';
import { DaraForm } from '@daracl/form';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { t } from '@/common/i18n';
import '@daracl/form/dist/daracl.form.css';

export type FormFieldDef = FormField;

export interface DaraFormHandle {
  /** 현재 값(검증 없이) */
  values: <T = Record<string, unknown>>() => T;
  /** 검증해서 통과하면 값, 아니면 null(오류는 필드 아래에 보이고 첫 필드로 초점이 간다) */
  validate: <T = Record<string, unknown>>() => T | null;
  /** 값 넣기. clear(기본 true)면 나머지 필드는 비운다 */
  setValues: (values: Record<string, unknown>, clear?: boolean) => void;
  reset: () => void;
  setDisabled: (name: string, disabled: boolean) => void;
  /** 서버 검증 오류 등: 필드로 초점 */
  focus: (name: string) => void;
  readonly form: DaraForm | null;
}

interface DaraFormViewProps {
  /** 필드 정의. 바뀌면 폼을 다시 만든다(값은 유지) */
  fields: FormFieldDef[];
  /** 처음 값(폼을 만들 때 한 번 넣는다. 바꾸려면 key 를 바꾸거나 setValues) */
  initialValues?: Record<string, unknown>;
  /** 라벨 위치(기본 위). 'left-left' 등 @daracl/form position */
  position?: string;
  labelWidth?: string | number;
  /** 저장 / 확인 단축키: 입력 칸에서 Enter(여러 줄 입력 제외) */
  onSubmit?: () => void;
  /** 값이 바뀌었을 때(현재 값 전체) */
  onChange?: (values: Record<string, unknown>) => void;
  className?: string;
  'aria-label'?: string;
}

/** 필수 입력 등 기본 메시지(한국어) */
const MESSAGE = {
  required: t('{label} 필수 입력 항목입니다.'),
  string: {
    minLength: t('{size}자 이상 입력하세요.'),
    maxLength: t('{size}자를 넘을 수 없습니다.'),
  },
  number: {
    min: t('{size} 이상이어야 합니다.'),
    max: t('{size} 이하여야 합니다.'),
  },
  type: { message: t('{type} 형식이 아닙니다.') },
};

/**
 * @daracl/form React 래퍼. DOM 은 DaraForm 이 만든다.
 * fields 는 값으로 비교해 모양이 바뀔 때만 다시 만든다(이벤트 콜백은 ref).
 */
export const DaraFormView = forwardRef<DaraFormHandle, DaraFormViewProps>(function DaraFormView(
  { fields, initialValues, position = 'top-left', labelWidth, onSubmit, onChange, className, 'aria-label': ariaLabel },
  ref,
) {
  const hostRef = useRef<HTMLFormElement>(null);
  const formRef = useRef<DaraForm | null>(null);
  const callbacks = useRef({ onSubmit, onChange });
  callbacks.current = { onSubmit, onChange };
  const shape = JSON.stringify(fields, (_key, value: unknown) => (typeof value === 'function' ? String(value) : value));

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const previous = formRef.current?.getValue();
    const form = new DaraForm(host, {
      autoFocus: false,
      preventNativeSubmit: true,
      style: { position, ...(labelWidth != null ? { labelWidth } : {}) },
      message: MESSAGE,
      fields,
    } as never);
    formRef.current = form;
    if (previous) form.setValue(previous);
    else if (initialValues) form.setValue(initialValues);
    const unsubscribe = form.subscribe(() => callbacks.current.onChange?.(form.getValue() as Record<string, unknown>));
    return () => {
      unsubscribe();
      form.destroy();
      if (formRef.current === form) formRef.current = null;
    };
    // 필드 모양(shape)이 바뀔 때만 다시 만든다
  }, [shape, position, labelWidth]);

  useImperativeHandle(ref, () => ({
    get form() {
      return formRef.current;
    },
    values: () => (formRef.current?.getValue() ?? {}) as never,
    validate: () => {
      const form = formRef.current;
      if (!form) return null;
      return form.isValidForm() ? (form.getValue() as never) : null;
    },
    setValues: (values, clear = true) => formRef.current?.setValue(values, clear),
    reset: () => formRef.current?.resetForm(),
    setDisabled: (name, disabled) => {
      formRef.current?.setFieldDisabled(name, disabled);
    },
    focus: (name) => {
      // daracl form 은 name 앞에 df_ 를 붙인다(getXssFieldName)
      const xssName = `df_${name.replace(/[&<>"']/g, '_')}`;
      const element = hostRef.current?.querySelector<HTMLElement>(`[name="${CSS.escape(xssName)}"], [name="${CSS.escape(name)}"]`);
      element?.focus();
    },
  }), []);

  return (
    <form
      ref={hostRef}
      noValidate
      aria-label={ariaLabel}
      className={className}
      onKeyDown={(event) => {
        const target = event.target as HTMLElement;
        if (event.key === 'Enter' && target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'file' && callbacks.current.onSubmit) {
          event.preventDefault();
          callbacks.current.onSubmit();
        }
      }}
      onSubmit={(event) => event.preventDefault()}
    />
  );
});
