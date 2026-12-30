import type { GridFieldOption } from '@daracl/grid-react';
import type { AiModel, AiPrompt, AiPromptForm, AiPromptLanguage, AiPromptType, AiProvider } from '../aiApis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { invalidField } from '@/http/api-result';
import {
  AI_PROMPT_LANGUAGES,
  AI_PROMPT_TYPES,
  copyAiPromptForm,
  deleteAiPrompt,
  emptyAiPromptContents,
  fetchAiModelNames,
  fetchAiPrompt,
  fetchAiPromptDefaults,
  fetchAiPrompts,
  fetchAiProviderNames,
  newAiPromptForm,
  publishAiPrompt,
  saveAiPrompt,
} from '../aiApis';
import { AiPromptHistoryDialog } from './AiPromptHistoryDialog';
import { YN_LIST } from './AiProvidersPage';

type Errors = Partial<Record<'promptName' | 'description' | 'promptType' | 'contents', string>>;

/** 공통(common) 프롬프트에 꼭 있어야 하는 구역 — 서버(AiSqlPrompts.COMMON_SECTIONS)와 같다 */
export const AI_PROMPT_COMMON_SECTIONS = [
  'table-selection',
  'generation',
  'task-fix',
  'task-refine',
  'selection-only',
  'rules-common',
  'answer-format',
  'labels',
  'retry-invalid',
  'retry-format',
  'retry-empty',
  'more-schema',
  'fix-request',
];

export function aiPromptTypeLabel(type: string): string {
  switch (type) {
    case 'common': return t('공통');
    case 'ddl': return 'DDL';
    default: return type.toUpperCase();
  }
}

export function aiPromptLanguageLabel(language: AiPromptLanguage): string {
  switch (language) {
    case 'ko': return '한국어';
    case 'en': return 'English';
    case 'ja': return '日本語';
    default: return '中文';
  }
}

/** 공통 프롬프트에서 빠진 구역("# 이름" 줄) */
export function missingCommonSections(text: string): string[] {
  const names = new Set(text.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/).filter((line) => /^# [a-z][a-z-]*\s*$/.test(line)).map((line) => line.slice(2).trim()));
  return AI_PROMPT_COMMON_SECTIONS.filter((name) => !names.has(name));
}

/** 서버(AiPromptRequestDTO / AiPromptServiceImpl)와 같은 규칙. 자리표시자와 labels 는 서버가 확인한다 */
export function validateAiPrompt(form: AiPromptForm): Errors {
  const errors: Errors = {};
  if (!form.promptName.trim()) errors.promptName = t('이름을 입력하세요.');
  else if (form.promptName.length > 255) errors.promptName = t('{0}자 이하로 입력하세요.', 255);
  if (form.description.length > 2000) errors.description = t('{0}자 이하로 입력하세요.', 2000);
  const filled = AI_PROMPT_LANGUAGES.filter((language) => form.contents[language].trim());
  if (filled.length === 0) errors.contents = t('프롬프트 내용을 한 언어 이상 입력하세요.');
  else if (form.promptType === 'common') {
    for (const language of filled) {
      const missing = missingCommonSections(form.contents[language]);
      if (missing.length > 0) {
        errors.contents = t('[{0}] 공통 프롬프트에 빠진 구역이 있습니다: {1}', aiPromptLanguageLabel(language), missing.map((name) => `# ${name}`).join(', '));
        break;
      }
    }
  }
  return errors;
}

/** 게시 상태 글: 게시 안 함 / 게시됨 / 게시 뒤에 고친 내용이 있음 */
export function aiPromptStatus(item: Pick<AiPrompt, 'currentVersion' | 'publishedVersion'>): string {
  if (!item.publishedVersion) return t('게시 안 함');
  if (item.publishedVersion === item.currentVersion) return `v${item.publishedVersion}`;
  return t('v{0} (저장 v{1})', item.publishedVersion, item.currentVersion);
}

function toForm(item: AiPrompt): AiPromptForm {
  return {
    promptId: item.promptId,
    promptName: item.promptName ?? '',
    description: item.description ?? '',
    promptType: item.promptType,
    useYn: item.useYn ? 'Y' : 'N',
    providerId: item.providerId ?? '',
    modelId: item.modelId ?? '',
    contents: { ...emptyAiPromptContents(), ...item.contents },
  };
}

/** 적용 대상 글: 모델 이름 > Provider 이름 > 전체 */
export function aiPromptScopeText(item: Pick<AiPrompt, 'providerId' | 'providerName' | 'modelId' | 'modelName'>): string {
  if (item.modelId) return item.modelName || item.modelId;
  if (item.providerId) return item.providerName || item.providerId;
  return t('전체');
}

/** 적용 대상 "전체" 의 선택 값. 빈 값은 dropdown 이 고르지 않은 것으로 보여서 따로 둔다 */
const SCOPE_ALL = '*';
const scopeValue = (id: string) => id || SCOPE_ALL;
const scopeId = (value: unknown) => (value === SCOPE_ALL || value == null ? '' : String(value));

type Row = AiPrompt & { typeText: string; scopeText: string; useText: string; statusText: string; history: string };

const GRID_FIELDS: GridFieldOption[] = [
  { name: 'typeText', label: t('종류'), width: 70, align: 'center' },
  { name: 'promptName', label: t('이름'), width: 150 },
  { name: 'scopeText', label: t('적용 대상'), width: 100 },
  { name: 'useText', label: t('사용'), width: 50, align: 'center' },
  { name: 'statusText', label: t('게시 버전'), width: 100, align: 'center' },
  // 행마다 이력 버튼(onCellButton)
  { name: 'history', label: t('이력'), width: 60, align: 'center', renderer: { type: 'button' } },
];

/** AI 프롬프트 관리(새 기능): SQL 생성 때 모델에게 보내는 글을 종류 / 언어별로 등록하고 버전을 게시한다 */
export default function AiPromptsPage() {
  const gridRef = useRef<ListGridHandle>(null);
  const formRef = useRef<DaraFormHandle>(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [form, setForm] = useState<AiPromptForm>(() => newAiPromptForm());
  const [saved, setSaved] = useState<AiPrompt | null>(null);
  const [language, setLanguage] = useState<AiPromptLanguage>('ko');
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const syncing = useRef(false);
  // 내용을 통째로 바꿀 때(다른 프롬프트 열기, 기본값 불러오기) 편집기를 새로 띄운다
  const [editorKey, setEditorKey] = useState(0);

  const [providers, setProviders] = useState<AiProvider[]>([]);
  const [models, setModels] = useState<AiModel[]>([]);

  useEffect(() => {
    fetchAiProviderNames().then(setProviders).catch(() => setProviders([]));
    fetchAiModelNames().then(setModels).catch(() => setModels([]));
  }, []);

  const isEdit = !!form.promptId;
  const typeOptions = useMemo(() => AI_PROMPT_TYPES.map((type) => ({ label: aiPromptTypeLabel(type), value: type as string })), []);
  const fields = useMemo<FormFieldDef[]>(() => {
    const providerOptions = [{ label: t('전체'), value: SCOPE_ALL }, ...providers.map((item) => ({ label: item.providerName, value: item.providerId }))];
    // 지워진 Provider / 모델이 지정돼 있어도 값은 보이게 한다
    if (form.providerId && !providerOptions.some((item) => item.value === form.providerId)) providerOptions.push({ label: form.providerId, value: form.providerId });
    const modelOptions = [
      { label: t('전체'), value: SCOPE_ALL },
      ...models.filter((item) => !form.providerId || item.providerId === form.providerId).map((item) => ({ label: form.providerId ? item.modelName : `${item.modelName} (${item.providerName ?? ''})`, value: item.modelId })),
    ];
    if (form.modelId && !modelOptions.some((item) => item.value === form.modelId)) modelOptions.push({ label: form.modelId, value: form.modelId });
    return [
      { name: 'promptType', label: t('종류'), renderType: 'dropdown', required: true, disabled: isEdit, description: isEdit ? t('종류는 바꿀 수 없습니다.') : t('공통: 지시문 · 답 형식 · 재요청 문구, 그 밖: 문장 종류별 SQL 작성 규칙'), listItem: { list: typeOptions } },
      { name: 'promptName', label: t('이름'), required: true, rule: { maxLength: 255 } },
      { name: 'useYn', label: t('사용 여부'), renderType: 'radio', listItem: { list: YN_LIST }, description: t('종류와 적용 대상이 같은 프롬프트는 하나만 사용합니다. 사용으로 저장하면 나머지는 사용 안 함이 됩니다.') },
      { name: 'providerId', label: 'Provider', renderType: 'dropdown', listItem: { list: providerOptions }, description: t('이 Provider 의 모델로 요청할 때만 씁니다. 전체면 모든 요청에 씁니다.') },
      { name: 'modelId', label: t('AI 모델'), renderType: 'dropdown', listItem: { list: modelOptions }, description: t('이 모델로 요청할 때만 씁니다. 모델 지정 > Provider 지정 > 전체 순으로 맞는 프롬프트를 씁니다.') },
      { name: 'description', label: t('설명'), renderType: 'textarea', rule: { maxLength: 2000 } },
    ] as FormFieldDef[];
  }, [isEdit, typeOptions, providers, models, form.providerId, form.modelId]);

  const metaValues = (next: AiPromptForm) => ({ promptType: next.promptType, promptName: next.promptName, useYn: next.useYn, providerId: scopeValue(next.providerId), modelId: scopeValue(next.modelId), description: next.description });

  const reset = (next: AiPromptForm, item: AiPrompt | null) => {
    setForm(next);
    setSaved(item);
    setEditorKey((value) => value + 1);
    syncing.current = true;
    try {
      formRef.current?.setValues(metaValues(next));
    } finally {
      syncing.current = false;
    }
  };

  const applySaved = (item: AiPrompt) => reset(toForm(item), item);

  const open = async (item: AiPrompt) => {
    try {
      applySaved(await fetchAiPrompt(item.promptId));
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    }
  };

  /** 목록의 이력 버튼: 그 프롬프트를 열고(열려 있지 않으면) 이력 창을 띄운다 */
  const openHistory = async (item: AiPrompt) => {
    if (form.promptId !== item.promptId && !await open(item)) return;
    setHistoryOpen(true);
  };

  const fromValues = (values: Record<string, unknown>, prev: AiPromptForm): AiPromptForm => {
    const text = (name: string) => String(values[name] ?? '');
    const type = text('promptType') as AiPromptType;
    const providerId = scopeId(values.providerId);
    let modelId = scopeId(values.modelId);
    const model = models.find((item) => item.modelId === modelId);
    // Provider 를 바꿔 모델이 그 Provider 의 것이 아니게 되면 모델 지정을 푼다
    if (providerId && model && model.providerId !== providerId) modelId = '';
    return {
      ...prev,
      // 모델만 고르면 Provider 는 그 모델의 것으로 맞춘다
      providerId: providerId || (modelId && model ? model.providerId : ''),
      modelId,
      promptName: text('promptName'),
      description: text('description'),
      useYn: values.useYn === 'N' ? 'N' : 'Y',
      // 수정에서는 종류를 바꾸지 않는다
      promptType: !prev.promptId && AI_PROMPT_TYPES.includes(type) ? type : prev.promptType,
    };
  };

  const changeValues = (values: Record<string, unknown>) => {
    if (syncing.current) return;
    const next = fromValues(values, form);
    setForm(next);
    // 맞춰 준 Provider / 모델 값을 입력 칸에도 반영한다
    if (next.providerId !== scopeId(values.providerId) || next.modelId !== scopeId(values.modelId)) {
      syncing.current = true;
      try {
        formRef.current?.setValues(metaValues(next));
      } finally {
        syncing.current = false;
      }
    }
  };

  /** 열어 둔 프롬프트를 복사해 새 프롬프트로 만든다(저장 전) */
  const copy = () => {
    if (!form.promptId) {
      toast.info(t('목록에서 복사할 프롬프트를 고르세요.'));
      return;
    }
    reset(copyAiPromptForm(form, t('{0} (복사)', form.promptName)), null);
    toast.info(t('복사했습니다. 이름과 적용 대상을 확인하고 저장하세요.'));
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

  const save = (publish: boolean) => {
    const values = formRef.current?.validate<Record<string, unknown>>();
    if (!values) return;
    const merged = fromValues(values, form);
    const found = validateAiPrompt(merged);
    const first = (Object.keys(found) as (keyof Errors)[])[0];
    if (first) {
      if (first !== 'contents') formRef.current?.focus(first);
      toast.error(found[first]!);
      return;
    }
    void run(async () => {
      if (publish && !await confirmDialog({ title: t('프롬프트 게시'), message: t('저장하고 바로 게시할까요? 게시한 내용은 다음 AI 요청부터 쓰입니다.'), confirmLabel: t('게시') })) return;
      const item = await saveAiPrompt(merged, publish);
      toast.success(publish ? t('저장하고 게시했습니다.') : t('저장했습니다.'));
      gridRef.current?.reload();
      applySaved(item);
    });
  };

  const publish = () => {
    if (!saved) return;
    void run(async () => {
      if (!await confirmDialog({ title: t('프롬프트 게시'), message: t('저장된 v{0} 을 게시할까요? 게시한 내용은 다음 AI 요청부터 쓰입니다.', saved.currentVersion), confirmLabel: t('게시') })) return;
      const item = await publishAiPrompt(saved.promptId);
      toast.success(t('게시했습니다.'));
      gridRef.current?.reload();
      setSaved((prev) => (prev ? { ...prev, publishedVersion: item.publishedVersion } : prev));
    });
  };

  const loadDefaults = () => {
    void run(async () => {
      const filled = AI_PROMPT_LANGUAGES.some((item) => form.contents[item].trim());
      if (filled && !await confirmDialog({ title: t('기본값 불러오기'), message: t('입력한 내용을 모든 언어의 기본값으로 바꿀까요? 저장하기 전에는 반영되지 않습니다.'), confirmLabel: t('불러오기') })) return;
      const defaults = await fetchAiPromptDefaults(form.promptType);
      setForm((prev) => ({ ...prev, contents: { ...emptyAiPromptContents(), ...defaults } }));
      setEditorKey((value) => value + 1);
    });
  };

  const remove = () => {
    if (!form.promptId) {
      toast.info(t('목록에서 지울 프롬프트를 고르세요.'));
      return;
    }
    void run(async () => {
      if (!await confirmDialog({ title: t('AI 프롬프트 삭제'), message: t('\'{0}\' 을 삭제할까요? 버전 이력도 함께 지워집니다.', form.promptName), confirmLabel: t('삭제'), destructive: true })) return;
      await deleteAiPrompt(form.promptId);
      toast.success(t('삭제했습니다.'));
      gridRef.current?.reload();
      reset(newAiPromptForm(), null);
    });
  };

  const create = () => reset(newAiPromptForm((typeFilter || 'select') as AiPromptType), null);

  const load = async (query: PageQuery) => {
    const list = await fetchAiPrompts(query.searchValue, typeFilter);
    return { list: list.map<Row>((item) => ({ ...item, typeText: aiPromptTypeLabel(item.promptType), scopeText: aiPromptScopeText(item), history: t('보기'), useText: item.useYn ? 'Y' : 'N', statusText: aiPromptStatus(item) })), pagination: null };
  };

  const content = form.contents[language];
  const dirtyAfterPublish = !!saved && saved.publishedVersion !== saved.currentVersion;

  return (
    <section>
      <PageHeader title={t('AI 프롬프트 관리')} description={t('SQL 생성 때 AI 모델에게 보내는 프롬프트를 종류 · 언어별로 관리합니다. 게시한 버전만 쓰이고, 없는 종류와 언어는 기본값으로 동작합니다.')} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <ListGrid<Row>
          ref={gridRef}
          label={t('AI 프롬프트 목록')}
          fields={GRID_FIELDS}
          load={load}
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          searchPlaceholder={t('이름, 설명')}
          dropdowns={[
            { name: 'promptType', label: t('종류'), width: 110, options: [{ label: t('전체'), value: '' }, ...typeOptions], value: typeFilter, onChange: setTypeFilter },
          ]}
          deps={[typeFilter]}
          rowIdField="promptId"
          height={adminGridHeight()}
          onRowClick={(item) => void open(item)}
          onCellButton={(name, item) => {
            if (name === 'history') void openHistory(item);
          }}
          rowClickFields={['promptName']}
        />

        <section aria-label={t('AI 프롬프트 정보')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-auto text-base font-semibold">{isEdit ? form.promptName || t('프롬프트 정보') : t('새 AI 프롬프트')}</h2>
            {saved && (
              <span className="text-xs text-muted-foreground" data-testid="ai-prompt-version">
                {t('저장 v{0}', saved.currentVersion)}
                {' · '}
                {saved.publishedVersion ? t('게시 v{0}', saved.publishedVersion) : t('게시 안 함')}
              </span>
            )}
            <Button size="sm" variant="outline" onClick={create} disabled={busy}>{t('새로 만들기')}</Button>
            {isEdit && <Button size="sm" variant="outline" onClick={copy} disabled={busy}>{t('복사')}</Button>}
            {isEdit && <Button size="sm" variant="outline" className="text-destructive" onClick={remove} disabled={busy}>{t('삭제')}</Button>}
            {isEdit && <Button size="sm" variant="outline" onClick={publish} disabled={busy || !dirtyAfterPublish}>{t('게시')}</Button>}
            <Button size="sm" variant="outline" onClick={() => save(false)} disabled={busy}>{t('저장')}</Button>
            <Button size="sm" onClick={() => save(true)} disabled={busy}>{t('저장 후 게시')}</Button>
          </div>
          {dirtyAfterPublish && (
            <p className="text-xs text-amber-700 dark:text-amber-400" data-testid="ai-prompt-unpublished">
              {saved.publishedVersion ? t('게시 뒤에 저장한 내용이 있습니다. 게시해야 AI 요청에 쓰입니다.') : t('아직 게시하지 않았습니다. 게시해야 AI 요청에 쓰입니다.')}
            </p>
          )}
          <DaraFormView ref={formRef} fields={fields} initialValues={metaValues(form)} onSubmit={() => save(false)} onChange={changeValues} aria-label={t('AI 프롬프트 입력')} />

          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-2 text-sm font-medium">{t('프롬프트 내용')}</span>
              <div role="tablist" aria-label={t('언어')} className="flex gap-1">
                {AI_PROMPT_LANGUAGES.map((item) => (
                  <Button
                    key={item}
                    role="tab"
                    aria-selected={item === language}
                    size="sm"
                    variant={item === language ? 'default' : 'outline'}
                    onClick={() => setLanguage(item)}
                  >
                    {aiPromptLanguageLabel(item)}
                    {!form.contents[item].trim() && <span className="ml-1 text-xs opacity-70">{t('(기본값)')}</span>}
                  </Button>
                ))}
              </div>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={loadDefaults} disabled={busy}>{t('기본값 불러오기')}</Button>
            </div>
            {/* 프롬프트는 markdown 편집기(Monaco)로 쓴다. 프롬프트 / 언어를 바꾸면 편집기를 새로 띄워 실행 취소 이력이 섞이지 않게 한다 */}
            <LazyCodeViewer
              key={`${form.promptId}-${editorKey}-${language}`}
              label={t('프롬프트 내용 ({0})', aiPromptLanguageLabel(language))}
              className="h-[30rem] overflow-hidden rounded-md border"
              language="markdown"
              wordWrap
              value={content}
              onChange={(value) => setForm((prev) => ({ ...prev, contents: { ...prev.contents, [language]: value } }))}
            />
            <p className="text-xs text-muted-foreground">
              {form.promptType === 'common'
                ? t('"# 이름" 줄로 구역을 나눕니다. 구역과 labels 의 이름, {DIALECT} · {MAX_TABLES} · {REASON} 은 지우거나 바꾸지 마세요.')
                : t('markdown 으로 규칙을 적습니다. 사용자 언어의 내용이 비어 있으면 그 언어는 기본값을 씁니다.')}
            </p>
          </div>
        </section>
      </div>

      {saved && (
        <AiPromptHistoryDialog
          open={historyOpen}
          prompt={saved}
          editing={form.contents}
          onClose={() => setHistoryOpen(false)}
          onChanged={(item) => {
            gridRef.current?.reload();
            applySaved(item);
          }}
        />
      )}
    </section>
  );
}
