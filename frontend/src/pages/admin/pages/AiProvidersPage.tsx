import type { GridFieldOption } from '@daracl/grid-react';
import type { AiProvider, AiProviderForm, EnabledFilter } from '../aiApis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { invalidField } from '@/http/api-result';
import { deleteAiProvider, fetchAiProvider, fetchAiProviders, newAiProviderForm, saveAiProvider } from '../aiApis';

type Errors = Partial<Record<keyof AiProviderForm, string>>;

/** 정렬순서 / 토큰 수 등 숫자 입력의 최댓값 */
export const AI_MAX_NUMBER = 2147483647;

export const YN_LIST = [{ label: 'Y', value: 'Y' }, { label: 'N', value: 'N' }];

/** 목록 toolbar 의 사용 여부 조건 */
export function enabledFilterOptions(): { label: string; value: string }[] {
  return [{ label: t('전체'), value: '' }, ...YN_LIST];
}

/** 빈 값이거나 범위 안의 정수 */
export function isIntegerIn(value: string, min: number): boolean {
  if (value === '') return true;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= AI_MAX_NUMBER;
}

/** 서버(AiProviderRequestDTO)와 같은 규칙 */
export function validateAiProvider(form: AiProviderForm): Errors {
  const errors: Errors = {};
  const code = form.providerCode.trim();
  if (!code) errors.providerCode = t('Provider 코드를 입력하세요.');
  else if (code.length > 50) errors.providerCode = t('{0}자 이하로 입력하세요.', 50);
  else if (!/^[\w-]+$/.test(code)) errors.providerCode = t('코드는 영문, 숫자, -, _ 만 쓸 수 있습니다.');
  if (!form.providerName.trim()) errors.providerName = t('이름을 입력하세요.');
  else if (form.providerName.length > 100) errors.providerName = t('{0}자 이하로 입력하세요.', 100);
  if (form.apiBaseUrl.length > 500) errors.apiBaseUrl = t('{0}자 이하로 입력하세요.', 500);
  if (form.apiVersion.length > 50) errors.apiVersion = t('{0}자 이하로 입력하세요.', 50);
  if (form.apiKey.length > 1000) errors.apiKey = t('{0}자 이하로 입력하세요.', 1000);
  if (!isIntegerIn(form.sortOrder, 0)) errors.sortOrder = t('0 이상의 정수를 입력하세요.');
  if (form.description.length > 1000) errors.description = t('{0}자 이하로 입력하세요.', 1000);
  return errors;
}

function toForm(item: AiProvider): AiProviderForm {
  return {
    providerId: item.providerId,
    providerCode: item.providerCode ?? '',
    providerName: item.providerName ?? '',
    apiBaseUrl: item.apiBaseUrl ?? '',
    apiVersion: item.apiVersion ?? '',
    apiKeyChange: false,
    apiKey: '',
    sortOrder: item.sortOrder == null ? '' : String(item.sortOrder),
    enabledYn: item.enabledYn ? 'Y' : 'N',
    description: item.description ?? '',
  };
}

/** 폼에 넣는 값(체크 상자는 'Y' / '') */
function toValues(form: AiProviderForm): Record<string, unknown> {
  return { ...form, apiKeyChange: form.apiKeyChange ? 'Y' : '' };
}

/** form 값 → AiProviderForm 일부(화면에 없는 필드는 건드리지 않는다) */
function fromValues(values: Record<string, unknown>): Partial<AiProviderForm> {
  const text = (name: string) => String(values[name] ?? '');
  const patch: Partial<AiProviderForm> = {
    providerCode: text('providerCode'),
    providerName: text('providerName'),
    apiBaseUrl: text('apiBaseUrl'),
    apiVersion: text('apiVersion'),
    sortOrder: text('sortOrder'),
    enabledYn: values.enabledYn === 'N' ? 'N' : 'Y',
    description: text('description'),
  };
  if ('apiKeyChange' in values) patch.apiKeyChange = String(values.apiKeyChange ?? '').includes('Y');
  if ('apiKey' in values) patch.apiKey = text('apiKey');
  return patch;
}

type Row = AiProvider & { enabledText: string; apiKeyText: string };

const GRID_FIELDS: GridFieldOption[] = [
  { name: 'providerName', label: t('이름'), width: 170 },
  { name: 'providerCode', label: t('코드'), width: 130 },
  { name: 'apiKeyText', label: 'API Key', width: 80, align: 'center' },
  { name: 'enabledText', label: t('사용'), width: 60, align: 'center' },
  { name: 'sortOrder', label: t('순서'), width: 60, align: 'right' },
];

/** AI Provider 관리(새 기능): AI 서비스 제공자의 연결 정보 */
export default function AiProvidersPage() {
  const gridRef = useRef<ListGridHandle>(null);
  const formRef = useRef<DaraFormHandle>(null);
  const [form, setForm] = useState<AiProviderForm>(newAiProviderForm);
  const [keySaved, setKeySaved] = useState(false);
  const [filter, setFilter] = useState<EnabledFilter>('');
  const [busy, setBusy] = useState(false);
  // 코드로 값을 넣는 동안에는 onChange 를 무시한다
  const syncing = useRef(false);

  const isEdit = !!form.providerId;
  // 수정은 "API Key 변경" 을 체크했을 때만 키 입력 칸을 둔다(저장된 키는 내려받지 않는다)
  const fields = useMemo<FormFieldDef[]>(() => [
    { name: 'providerCode', label: t('Provider 코드'), required: true, rule: { maxLength: 50 }, description: t('영문, 숫자, -, _') },
    { name: 'providerName', label: t('이름'), required: true, rule: { maxLength: 100 } },
    { name: 'apiBaseUrl', label: 'API Base URL', rule: { maxLength: 500 } },
    { name: 'apiVersion', label: t('API 버전'), rule: { maxLength: 50 } },
    ...(isEdit ? [{ name: 'apiKeyChange', label: 'API Key', renderType: 'checkbox', listItem: { list: [{ label: t('API Key 변경'), value: 'Y' }] } } as FormFieldDef] : []),
    ...(!isEdit || form.apiKeyChange
      ? [{ name: 'apiKey', label: isEdit ? t('새 API Key') : 'API Key', renderType: 'password', rule: { maxLength: 1000 }, description: isEdit ? t('비워 두면 저장된 API Key 를 지웁니다.') : t('암호화해서 저장하며 다시 보여 주지 않습니다.') } as FormFieldDef]
      : []),
    { name: 'sortOrder', label: t('정렬순서'), renderType: 'number', rule: { min: 0, max: AI_MAX_NUMBER } },
    { name: 'enabledYn', label: t('사용 여부'), renderType: 'radio', listItem: { list: YN_LIST } },
    { name: 'description', label: t('설명'), renderType: 'textarea', rule: { maxLength: 1000 } },
  ], [isEdit, form.apiKeyChange]);

  const reset = (next: AiProviderForm = newAiProviderForm(), saved = false) => {
    setForm(next);
    setKeySaved(saved);
    syncing.current = true;
    try {
      formRef.current?.setValues(toValues(next));
    } finally {
      syncing.current = false;
    }
  };

  const open = async (item: AiProvider) => {
    try {
      const detail = await fetchAiProvider(item.providerId);
      reset(toForm(detail), detail.apiKeySaved);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const changeValues = (values: Record<string, unknown>) => {
    if (syncing.current) return;
    setForm((prev) => {
      const next = { ...prev, ...fromValues(values) };
      // 변경을 풀면 입력하던 키는 버린다
      if (!next.apiKeyChange && prev.providerId) next.apiKey = '';
      return next;
    });
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      const field = invalidField(e);
      if (field) formRef.current?.focus(field);
      toast.error((e as Error).message || t('입력 값을 확인하세요.'));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const values = formRef.current?.validate<Record<string, unknown>>();
    if (!values) return;
    const merged = { ...form, ...fromValues(values) };
    const found = validateAiProvider(merged);
    const first = (Object.keys(found) as (keyof Errors)[])[0];
    if (first) {
      formRef.current?.focus(first);
      toast.error(found[first]!);
      return;
    }
    void run(async () => {
      const saved = await saveAiProvider(merged);
      toast.success(t('저장했습니다.'));
      gridRef.current?.reload();
      reset(toForm(saved), saved.apiKeySaved);
    });
  };

  const remove = () => {
    if (!form.providerId) {
      toast.info(t('목록에서 지울 Provider 를 고르세요.'));
      return;
    }
    void run(async () => {
      if (!await confirmDialog({ title: t('AI Provider 삭제'), message: t('\'{0}\' 을 삭제할까요?\n모델이 남아 있으면 삭제할 수 없습니다.', form.providerName), confirmLabel: t('삭제'), destructive: true })) return;
      await deleteAiProvider(form.providerId);
      toast.success(t('삭제했습니다.'));
      gridRef.current?.reload();
      reset();
    });
  };

  const load = async (query: Parameters<typeof fetchAiProviders>[0]) => {
    const result = await fetchAiProviders(query, filter);
    return { ...result, list: result.list.map<Row>((item) => ({ ...item, enabledText: item.enabledYn ? 'Y' : 'N', apiKeyText: item.apiKeySaved ? t('저장됨') : '' })) };
  };

  return (
    <section>
      <PageHeader title={t('AI Provider 관리')} description={t('AI 서비스 제공자의 연결 정보를 관리합니다.')} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ListGrid<Row>
          ref={gridRef}
          label={t('AI Provider 목록')}
          fields={GRID_FIELDS}
          load={load}
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          searchPlaceholder={t('코드, 이름')}
          dropdowns={[{ name: 'enabledYn', label: t('사용'), width: 90, options: enabledFilterOptions(), value: filter, onChange: (value) => setFilter(value as EnabledFilter) }]}
          deps={[filter]}
          rowIdField="providerId"
          height={adminGridHeight()}
          onRowClick={(item) => void open(item)}
          rowClickFields={['providerName']}
        />

        <section aria-label={t('AI Provider 정보')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-auto text-base font-semibold">{isEdit ? form.providerName || t('Provider 정보') : t('새 AI Provider')}</h2>
            <Button size="sm" variant="outline" onClick={() => reset()} disabled={busy}>{t('새로 만들기')}</Button>
            {isEdit && <Button size="sm" variant="outline" className="text-destructive" onClick={remove} disabled={busy}>{t('삭제')}</Button>}
            <Button size="sm" onClick={save} disabled={busy}>{t('저장')}</Button>
          </div>
          {isEdit && (
            <p className="text-xs text-muted-foreground" data-testid="ai-provider-key-state">
              {`API Key : ${keySaved ? t('저장되어 있습니다.') : t('저장된 값이 없습니다.')}`}
            </p>
          )}
          <DaraFormView ref={formRef} fields={fields} initialValues={toValues(form)} onSubmit={save} onChange={changeValues} aria-label={t('AI Provider 입력')} />
        </section>
      </div>
    </section>
  );
}
