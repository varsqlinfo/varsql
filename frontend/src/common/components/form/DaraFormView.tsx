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
  /** 서버 검증 오류 등: 필드로 초점(탭 안의 필드면 그 탭을 먼저 연다) */
  focus: (name: string) => void;
  /** renderType 'tab' 필드의 탭 열기(index: 0 부터) */
  activateTab: (index: number) => void;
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

/** 탭 하나(renderType 'tab' 의 children 하나). daracl form 은 탭마다 따로 폼을 만든다 */
interface TabPane {
  /** 탭 필드(renderType tab) 이름 */
  tab: string;
  form: DaraForm;
  names: string[];
}

function fieldNames(fields: FormFieldDef[]): string[] {
  return fields.flatMap((field) => [field.name, ...fieldNames(field.children ?? [])]).filter(Boolean);
}

/** 필드 정의 복사. daracl form 이 탭 정의에 $parent 등을 달아 원본(shape 비교 대상)이 바뀌지 않게 한다 */
function cloneFields<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneFields(item) as unknown) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneFields(item) as unknown])) as T;
  }
  return value;
}

function tabPanes(form: DaraForm, fields: FormFieldDef[]): TabPane[] {
  const panes: TabPane[] = [];
  fields.forEach((def) => {
    if (def.renderType !== 'tab') return;
    const info = form.getField(def.name) as { children?: { $tabForm?: DaraForm }[] } | undefined;
    (info?.children ?? []).forEach((child, index) => {
      if (child.$tabForm) panes.push({ tab: def.name, form: child.$tabForm, names: fieldNames(def.children?.[index]?.children ?? []) });
    });
  });
  return panes;
}

/**
 * 값 넣기. 탭 안의 필드는 그 탭의 폼에 자기 값만 넣는다
 * (daracl form 은 자기 필드가 아닌 값도 보관했다가 getValue 로 돌려줘, 통째로 넣으면 탭끼리 값을 덮어쓴다).
 */
function applyValues(form: DaraForm, panes: TabPane[], values: Record<string, unknown>, clear: boolean) {
  const owned = new Set(panes.flatMap((pane) => pane.names));
  form.setValue(Object.fromEntries(Object.entries(values).filter(([key]) => !owned.has(key))), clear);
  panes.forEach((pane) => {
    const part = Object.fromEntries(pane.names.filter((name) => name in values).map((name) => [name, values[name]]));
    if (Object.keys(part).length > 0) pane.form.setValue(part, false);
  });
}

/** 현재 값. 탭 필드는 탭별 묶음으로 나오므로 풀어서 한 단계로 돌려준다 */
function readValues(form: DaraForm, panes: TabPane[]): Record<string, unknown> {
  const values = { ...(form.getValue() as Record<string, unknown>) };
  panes.forEach((pane) => delete values[pane.tab]);
  panes.forEach((pane) => Object.assign(values, pane.form.getValue() as Record<string, unknown>));
  return values;
}

/** 요소가 닫힌 탭 안에 있으면 그 탭을 연다 */
function openTabOf(host: HTMLElement, element: Element | null | undefined) {
  const panel = element?.closest('.df-tab-panel');
  if (!panel || panel.classList.contains('active')) return;
  const id = panel.getAttribute('tab-panel-id') ?? '';
  host.querySelector<HTMLElement>(`.df-tab-item[data-tab-id="${CSS.escape(id)}"]`)?.click();
}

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
  const panesRef = useRef<TabPane[]>([]);
  /** 폼을 다시 만들 때 넘겨줄 직전 값 */
  const keptRef = useRef<Record<string, unknown> | undefined>(undefined);
  const callbacks = useRef({ onSubmit, onChange });
  callbacks.current = { onSubmit, onChange };
  const shape = JSON.stringify(fields, (_key, value: unknown) => (typeof value === 'function' ? String(value) : value));

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const previous = keptRef.current;
    const form = new DaraForm(host, {
      autoFocus: false,
      preventNativeSubmit: true,
      style: { position, ...(labelWidth != null ? { labelWidth } : {}) },
      message: MESSAGE,
      fields: cloneFields(fields),
    } as never);
    formRef.current = form;
    const panes = tabPanes(form, fields);
    panesRef.current = panes;
    const start = previous ?? initialValues;
    if (start) applyValues(form, panes, start, true);
    // 값을 넣으며 초기화하면 잠금이 풀린다. 필드 정의에서 잠근(disabled) 칸은 다시 잠근다
    fields.forEach((field) => {
      if (field.disabled === true && field.name) form.setFieldDisabled(field.name, true);
    });
    // 탭 안의 입력은 탭의 폼이 알린다
    const notify = () => callbacks.current.onChange?.(readValues(form, panes));
    const unsubscribes = [form, ...panes.map((pane) => pane.form)].map((item) => item.subscribe(notify));
    // daracl form 의 숫자 칸은 keyup 에서만 알린다. 붙여넣기 / 끌어 놓기 / 자동 완성처럼 키 입력 없이 값이 바뀌어도 알린다
    host.addEventListener('input', notify);
    return () => {
      host.removeEventListener('input', notify);
      unsubscribes.forEach((unsubscribe) => unsubscribe());
      keptRef.current = readValues(form, panes);
      panesRef.current = [];
      form.destroy();
      if (formRef.current === form) formRef.current = null;
    };
    // 필드 모양(shape)이 바뀔 때만 다시 만든다
  }, [shape, position, labelWidth]);

  useImperativeHandle(ref, () => ({
    get form() {
      return formRef.current;
    },
    values: () => (formRef.current ? readValues(formRef.current, panesRef.current) : {}) as never,
    validate: () => {
      const form = formRef.current;
      if (!form) return null;
      if (form.isValidForm()) return readValues(form, panesRef.current) as never;
      // 오류가 닫힌 탭에 있으면 그 탭을 연다
      const host = hostRef.current;
      if (host) openTabOf(host, host.querySelector('.df-tab-panel .df-form-group.invalid'));
      return null;
    },
    setValues: (values, clear = true) => {
      if (formRef.current) applyValues(formRef.current, panesRef.current, values, clear);
    },
    reset: () => formRef.current?.resetForm(),
    setDisabled: (name, disabled) => {
      formRef.current?.setFieldDisabled(name, disabled);
    },
    focus: (name) => {
      // daracl form 은 name 앞에 df_ 를 붙인다(getXssFieldName)
      const xssName = `df_${name.replace(/[&<>"']/g, '_')}`;
      const host = hostRef.current;
      const element = host?.querySelector<HTMLElement>(`[name="${CSS.escape(xssName)}"], [name="${CSS.escape(name)}"]`);
      if (host) openTabOf(host, element);
      element?.focus();
    },
    activateTab: (index) => {
      hostRef.current?.querySelectorAll<HTMLElement>('.df-tab-header')[0]?.querySelectorAll<HTMLElement>(':scope > .df-tab-item')[index]?.click();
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
