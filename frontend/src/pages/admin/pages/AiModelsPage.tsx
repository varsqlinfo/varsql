import type { GridFieldOption } from '@daracl/grid-react';
import type { AiModel, AiModelForm, AiProvider, EnabledFilter } from '../aiApis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { invalidField } from '@/http/api-result';
import { deleteAiModel, fetchAiModel, fetchAiModels, fetchAiProviderNames, newAiModelForm, saveAiModel } from '../aiApis';
import { AI_MAX_NUMBER, enabledFilterOptions, isIntegerIn, YN_LIST } from './AiProvidersPage';

type Errors = Partial<Record<keyof AiModelForm, string>>;

/** 모델 옵션은 비어 있거나 JSON 객체 */
export function isJsonObjectText(value: string): boolean {
  if (!value.trim()) return true;
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

/** 서버(AiModelRequestDTO / AiMgmtServiceImpl)와 같은 규칙 */
export function validateAiModel(form: AiModelForm): Errors {
  const errors: Errors = {};
  if (!form.providerId) errors.providerId = t('Provider 를 선택하세요.');
  const code = form.modelCode.trim();
  if (!code) errors.modelCode = t('모델 코드를 입력하세요.');
  else if (code.length > 100) errors.modelCode = t('{0}자 이하로 입력하세요.', 100);
  else if (/\s/.test(code)) errors.modelCode = t('모델 코드에는 공백을 쓸 수 없습니다.');
  if (!form.modelName.trim()) errors.modelName = t('이름을 입력하세요.');
  else if (form.modelName.length > 150) errors.modelName = t('{0}자 이하로 입력하세요.', 150);
  if (form.defaultYn === 'Y' && form.enabledYn === 'N') errors.enabledYn = t('기본 모델은 사용 안 함으로 둘 수 없습니다.');
  if (!isIntegerIn(form.sortOrder, 0)) errors.sortOrder = t('0 이상의 정수를 입력하세요.');
  if (!isIntegerIn(form.maxOutputTokens, 1)) errors.maxOutputTokens = t('1 이상의 정수를 입력하세요.');
  if (!isIntegerIn(form.requestTimeoutMs, 1)) errors.requestTimeoutMs = t('1 이상의 정수를 입력하세요.');
  if (form.modelOptions.length > 2000) errors.modelOptions = t('{0}자 이하로 입력하세요.', 2000);
  else if (!isJsonObjectText(form.modelOptions)) errors.modelOptions = t('모델 옵션은 JSON 객체로 입력하세요. 예: {"temperature": 0.2}');
  if (form.description.length > 1000) errors.description = t('{0}자 이하로 입력하세요.', 1000);
  return errors;
}

const yn = (value: boolean) => (value ? 'Y' : 'N');
const numberText = (value: number | null) => (value == null ? '' : String(value));

function toForm(item: AiModel): AiModelForm {
  return {
    modelId: item.modelId,
    providerId: item.providerId,
    modelCode: item.modelCode ?? '',
    modelName: item.modelName ?? '',
    description: item.description ?? '',
    enabledYn: yn(item.enabledYn),
    defaultYn: yn(item.defaultYn),
    sqlEnabledYn: yn(item.sqlEnabledYn),
    supportsStructuredOutputYn: yn(item.supportsStructuredOutputYn),
    sortOrder: numberText(item.sortOrder),
    maxOutputTokens: numberText(item.maxOutputTokens),
    // 기본값 {} 는 빈 칸으로 보여 준다
    modelOptions: !item.modelOptions || item.modelOptions.trim() === '{}' ? '' : item.modelOptions,
    requestTimeoutMs: numberText(item.requestTimeoutMs),
  };
}

function fromValues(values: Record<string, unknown>): Partial<AiModelForm> {
  const text = (name: string) => String(values[name] ?? '');
  const flag = (name: string) => (values[name] === 'Y' ? 'Y' : 'N');
  const patch: Partial<AiModelForm> = {
    modelCode: text('modelCode'),
    modelName: text('modelName'),
    description: text('description'),
    enabledYn: flag('enabledYn'),
    defaultYn: flag('defaultYn'),
    sqlEnabledYn: flag('sqlEnabledYn'),
    supportsStructuredOutputYn: flag('supportsStructuredOutputYn'),
    sortOrder: text('sortOrder'),
    maxOutputTokens: text('maxOutputTokens'),
    modelOptions: text('modelOptions'),
    requestTimeoutMs: text('requestTimeoutMs'),
  };
  if ('providerId' in values) patch.providerId = text('providerId');
  return patch;
}

type Row = AiModel & { enabledText: string; defaultText: string; sqlText: string };

const GRID_FIELDS: GridFieldOption[] = [
  { name: 'modelName', label: t('이름'), width: 170 },
  { name: 'modelCode', label: t('모델 코드'), width: 170 },
  { name: 'providerName', label: 'Provider', width: 130 },
  { name: 'defaultText', label: t('기본'), width: 60, align: 'center' },
  { name: 'sqlText', label: 'SQL', width: 60, align: 'center' },
  { name: 'enabledText', label: t('사용'), width: 60, align: 'center' },
];

const providerLabel = (provider: AiProvider) => `${provider.providerName} (${provider.providerCode})`;

/** AI 모델 관리(새 기능): Provider 별 모델과 옵션 */
export default function AiModelsPage() {
  const gridRef = useRef<ListGridHandle>(null);
  const formRef = useRef<DaraFormHandle>(null);
  const [providers, setProviders] = useState<AiProvider[]>([]);
  const [providerFilter, setProviderFilter] = useState('');
  const [filter, setFilter] = useState<EnabledFilter>('');
  const [form, setForm] = useState<AiModelForm>(() => newAiModelForm());
  const [busy, setBusy] = useState(false);
  const syncing = useRef(false);

  useEffect(() => {
    fetchAiProviderNames().then(setProviders).catch(() => setProviders([]));
  }, []);

  const isEdit = !!form.modelId;
  const fields = useMemo<FormFieldDef[]>(() => {
    const options = providers.map((item) => ({ label: providerLabel(item), value: item.providerId }));
    // 수정 대상의 Provider 가 목록에 없어도 값은 보이게 한다
    if (form.providerId && !options.some((item) => item.value === form.providerId)) options.push({ label: form.providerId, value: form.providerId });
    return [
      { name: 'providerId', label: 'Provider', renderType: 'dropdown', required: true, disabled: isEdit, description: isEdit ? t('Provider 는 바꿀 수 없습니다.') : undefined, listItem: { list: options } },
      { name: 'modelCode', label: t('모델 코드'), required: true, rule: { maxLength: 100 }, description: t('API 를 부를 때 쓰는 모델명') },
      { name: 'modelName', label: t('이름'), required: true, rule: { maxLength: 150 } },
      { name: 'sortOrder', label: t('정렬순서'), renderType: 'number', rule: { min: 0, max: AI_MAX_NUMBER } },
      { name: 'enabledYn', label: t('사용 여부'), renderType: 'radio', listItem: { list: YN_LIST } },
      { name: 'defaultYn', label: t('기본 모델'), renderType: 'radio', listItem: { list: YN_LIST }, description: t('Provider 마다 하나. 기본으로 지정하면 이전 기본 모델은 풀립니다.') },
      { name: 'sqlEnabledYn', label: t('SQL 생성에 사용'), renderType: 'radio', listItem: { list: YN_LIST } },
      { name: 'supportsStructuredOutputYn', label: t('구조화 출력 지원'), renderType: 'radio', listItem: { list: YN_LIST } },
      { name: 'maxOutputTokens', label: t('최대 출력 토큰'), renderType: 'number', rule: { min: 1, max: AI_MAX_NUMBER } },
      { name: 'requestTimeoutMs', label: t('요청 제한 시간(ms)'), renderType: 'number', rule: { min: 1, max: AI_MAX_NUMBER } },
      { name: 'modelOptions', label: t('모델 옵션'), renderType: 'textarea', rule: { maxLength: 2000 }, description: t('JSON 객체. 예: {"temperature": 0.2}') },
      { name: 'description', label: t('설명'), renderType: 'textarea', rule: { maxLength: 1000 } },
    ] as FormFieldDef[];
  }, [providers, isEdit, form.providerId]);

  const reset = (next: AiModelForm = newAiModelForm(providerFilter || (providers.length === 1 ? providers[0].providerId : ''))) => {
    setForm(next);
    syncing.current = true;
    try {
      formRef.current?.setValues({ ...next });
    } finally {
      syncing.current = false;
    }
  };

  const open = async (item: AiModel) => {
    try {
      reset(toForm(await fetchAiModel(item.modelId)));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const changeValues = (values: Record<string, unknown>) => {
    if (syncing.current) return;
    setForm((prev) => {
      const patch = fromValues(values);
      // 수정에서는 Provider 를 바꾸지 않는다
      if (prev.modelId) delete patch.providerId;
      return { ...prev, ...patch };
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
    const patch = fromValues(values);
    if (form.modelId) delete patch.providerId;
    const merged = { ...form, ...patch };
    const found = validateAiModel(merged);
    const first = (Object.keys(found) as (keyof Errors)[])[0];
    if (first) {
      formRef.current?.focus(first);
      toast.error(found[first]!);
      return;
    }
    void run(async () => {
      const saved = await saveAiModel(merged);
      toast.success(t('저장했습니다.'));
      gridRef.current?.reload();
      reset(toForm(saved));
    });
  };

  const remove = () => {
    if (!form.modelId) {
      toast.info(t('목록에서 지울 모델을 고르세요.'));
      return;
    }
    void run(async () => {
      if (!await confirmDialog({ title: t('AI 모델 삭제'), message: t('\'{0}\' 을 삭제할까요?', form.modelName), confirmLabel: t('삭제'), destructive: true })) return;
      await deleteAiModel(form.modelId);
      toast.success(t('삭제했습니다.'));
      gridRef.current?.reload();
      reset();
    });
  };

  const load = async (query: Parameters<typeof fetchAiModels>[0]) => {
    const result = await fetchAiModels(query, providerFilter, filter);
    return { ...result, list: result.list.map<Row>((item) => ({ ...item, enabledText: yn(item.enabledYn), defaultText: item.defaultYn ? 'Y' : '', sqlText: item.sqlEnabledYn ? 'Y' : '' })) };
  };

  return (
    <section>
      <PageHeader title={t('AI 모델 관리')} description={t('Provider 별 AI 모델과 옵션을 관리합니다.')} />
      {providers.length === 0 && <p className="mb-3 text-sm text-muted-foreground" data-testid="ai-model-no-provider">{t('먼저 AI Provider 를 등록하세요.')}</p>}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ListGrid<Row>
          ref={gridRef}
          label={t('AI 모델 목록')}
          fields={GRID_FIELDS}
          load={load}
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          searchPlaceholder={t('코드, 이름')}
          dropdowns={[
            { name: 'providerId', label: 'Provider', width: 160, options: [{ label: t('전체'), value: '' }, ...providers.map((item) => ({ label: item.providerName, value: item.providerId }))], value: providerFilter, onChange: setProviderFilter },
            { name: 'enabledYn', label: t('사용'), width: 90, options: enabledFilterOptions(), value: filter, onChange: (value) => setFilter(value as EnabledFilter) },
          ]}
          deps={[providerFilter, filter]}
          rowIdField="modelId"
          height={adminGridHeight({ scrollX: true })}
          onRowClick={(item) => void open(item)}
          rowClickFields={['modelName']}
        />

        <section aria-label={t('AI 모델 정보')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-auto text-base font-semibold">{isEdit ? form.modelName || t('모델 정보') : t('새 AI 모델')}</h2>
            <Button size="sm" variant="outline" onClick={() => reset()} disabled={busy}>{t('새로 만들기')}</Button>
            {isEdit && <Button size="sm" variant="outline" className="text-destructive" onClick={remove} disabled={busy}>{t('삭제')}</Button>}
            <Button size="sm" onClick={save} disabled={busy}>{t('저장')}</Button>
          </div>
          <DaraFormView ref={formRef} fields={fields} initialValues={{ ...form }} onSubmit={save} onChange={changeValues} aria-label={t('AI 모델 입력')} />
        </section>
      </div>
    </section>
  );
}
