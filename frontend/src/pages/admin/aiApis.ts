import type { PageQuery, PageResult } from '@/common/hooks/usePagedList';
import { request, toForm } from '@/http/axios';
import { itemRequest, listRequest, pageParams, pageRequest } from '@/http/paged';

/* AI 설정 API(/api/admin/ai/**, docs/09). 요청 값은 form 파라미터 */

type Yn = 'Y' | 'N';

/** 목록의 사용 여부 조건. 빈 값이면 전체 */
export type EnabledFilter = '' | Yn;

/* ---------------- Provider ---------------- */

/** AI 서비스 제공자(VTAI_PROVIDER). API Key 는 원문 대신 저장 여부만 받는다 */
export interface AiProvider {
  providerId: string;
  providerCode: string;
  providerName: string;
  apiBaseUrl: string | null;
  apiKeySaved: boolean;
  apiVersion: string | null;
  enabledYn: boolean;
  sortOrder: number | null;
  description: string | null;
  regDt: string | null;
  updDt: string | null;
}

export interface AiProviderForm {
  /** 비어 있으면 새로 만든다 */
  providerId: string;
  providerCode: string;
  providerName: string;
  apiBaseUrl: string;
  apiVersion: string;
  /** 수정할 때 API Key 를 바꿀지. 새로 만들 때는 입력한 값을 그대로 저장한다 */
  apiKeyChange: boolean;
  apiKey: string;
  /** 비우면 새 Provider 는 마지막 순서, 수정은 그대로 */
  sortOrder: string;
  enabledYn: Yn;
  description: string;
}

export function newAiProviderForm(): AiProviderForm {
  return { providerId: '', providerCode: '', providerName: '', apiBaseUrl: '', apiVersion: '', apiKeyChange: false, apiKey: '', sortOrder: '', enabledYn: 'Y', description: '' };
}

export async function fetchAiProviders(query: PageQuery, enabledYn: EnabledFilter = ''): Promise<PageResult<AiProvider>> {
  return pageRequest<AiProvider>('/admin/ai/providers', pageParams(query, { enabledYn: enabledYn || undefined }));
}

/** Provider 선택 목록(전체) */
export async function fetchAiProviderNames(): Promise<AiProvider[]> {
  return listRequest<AiProvider>('/admin/ai/providers/names');
}

export async function fetchAiProvider(providerId: string): Promise<AiProvider> {
  return itemRequest<AiProvider>(`/admin/ai/providers/${encodeURIComponent(providerId)}`);
}

/** 저장할 값. 수정에서 API Key 를 바꾸지 않으면 키를 보내지 않는다 */
export function aiProviderPayload(form: AiProviderForm): Record<string, unknown> {
  const keyChanged = !form.providerId || form.apiKeyChange;
  return {
    providerId: form.providerId || undefined,
    providerCode: form.providerCode.trim(),
    providerName: form.providerName.trim(),
    apiBaseUrl: form.apiBaseUrl.trim(),
    apiVersion: form.apiVersion.trim(),
    apiKeyChange: keyChanged,
    apiKey: keyChanged ? form.apiKey : '',
    sortOrder: form.sortOrder === '' ? undefined : Number(form.sortOrder),
    enabledYn: form.enabledYn === 'Y',
    description: form.description,
  };
}

export async function saveAiProvider(form: AiProviderForm): Promise<AiProvider> {
  return (await request({ url: '/admin/ai/providers', method: 'post', data: toForm(aiProviderPayload(form)) })).item as AiProvider;
}

/** 모델이 남아 있으면 서버가 거부한다 */
export async function deleteAiProvider(providerId: string): Promise<void> {
  await request({ url: `/admin/ai/providers/${encodeURIComponent(providerId)}`, method: 'delete' });
}

/* ---------------- Model ---------------- */

/** AI 모델(VTAI_MODEL) */
export interface AiModel {
  modelId: string;
  providerId: string;
  providerName: string | null;
  modelCode: string;
  modelName: string;
  description: string | null;
  enabledYn: boolean;
  defaultYn: boolean;
  sqlEnabledYn: boolean;
  supportsStructuredOutputYn: boolean;
  sortOrder: number | null;
  maxOutputTokens: number | null;
  /** 모델 옵션(JSON 객체 문자열) */
  modelOptions: string | null;
  requestTimeoutMs: number | null;
  regDt: string | null;
  updDt: string | null;
}

export interface AiModelForm {
  /** 비어 있으면 새로 만든다 */
  modelId: string;
  /** 수정할 때는 바꿀 수 없다 */
  providerId: string;
  modelCode: string;
  modelName: string;
  description: string;
  enabledYn: Yn;
  defaultYn: Yn;
  sqlEnabledYn: Yn;
  supportsStructuredOutputYn: Yn;
  sortOrder: string;
  maxOutputTokens: string;
  modelOptions: string;
  requestTimeoutMs: string;
}

export function newAiModelForm(providerId = ''): AiModelForm {
  return {
    modelId: '',
    providerId,
    modelCode: '',
    modelName: '',
    description: '',
    enabledYn: 'Y',
    defaultYn: 'N',
    sqlEnabledYn: 'N',
    supportsStructuredOutputYn: 'N',
    sortOrder: '',
    maxOutputTokens: '',
    modelOptions: '',
    requestTimeoutMs: '',
  };
}

export async function fetchAiModels(query: PageQuery, providerId = '', enabledYn: EnabledFilter = ''): Promise<PageResult<AiModel>> {
  return pageRequest<AiModel>('/admin/ai/models', pageParams(query, { providerId: providerId || undefined, enabledYn: enabledYn || undefined }));
}

export async function fetchAiModel(modelId: string): Promise<AiModel> {
  return itemRequest<AiModel>(`/admin/ai/models/${encodeURIComponent(modelId)}`);
}

const numberOrUndefined = (value: string) => (value === '' ? undefined : Number(value));

export function aiModelPayload(form: AiModelForm): Record<string, unknown> {
  return {
    modelId: form.modelId || undefined,
    providerId: form.providerId,
    modelCode: form.modelCode.trim(),
    modelName: form.modelName.trim(),
    description: form.description,
    enabledYn: form.enabledYn === 'Y',
    defaultYn: form.defaultYn === 'Y',
    sqlEnabledYn: form.sqlEnabledYn === 'Y',
    supportsStructuredOutputYn: form.supportsStructuredOutputYn === 'Y',
    sortOrder: numberOrUndefined(form.sortOrder),
    maxOutputTokens: numberOrUndefined(form.maxOutputTokens),
    modelOptions: form.modelOptions.trim(),
    requestTimeoutMs: numberOrUndefined(form.requestTimeoutMs),
  };
}

export async function saveAiModel(form: AiModelForm): Promise<AiModel> {
  return (await request({ url: '/admin/ai/models', method: 'post', data: toForm(aiModelPayload(form)) })).item as AiModel;
}

export async function deleteAiModel(modelId: string): Promise<void> {
  await request({ url: `/admin/ai/models/${encodeURIComponent(modelId)}`, method: 'delete' });
}

/* ---------------- Prompt ---------------- */

/** 프롬프트 종류(VTAI_PROMPT.PROMPT_TYPE). common 은 문장 종류와 관계없는 공통 구역 전부 */
export const AI_PROMPT_TYPES = ['common', 'select', 'insert', 'update', 'delete', 'ddl'] as const;
export type AiPromptType = (typeof AI_PROMPT_TYPES)[number];

/** 프롬프트를 두는 언어(화면이 지원하는 언어) */
export const AI_PROMPT_LANGUAGES = ['ko', 'en', 'ja', 'zh'] as const;
export type AiPromptLanguage = (typeof AI_PROMPT_LANGUAGES)[number];

/** 언어 → 내용(markdown). 비어 있는 언어는 기본값을 쓴다 */
export type AiPromptContents = Partial<Record<AiPromptLanguage, string>>;

/** AI 프롬프트(VTAI_PROMPT). 목록에는 contents 가 없다 */
export interface AiPrompt {
  promptId: string;
  promptName: string;
  description: string | null;
  promptType: AiPromptType;
  useYn: boolean;
  /** 적용 대상. 둘 다 없으면 모든 모델 요청에 쓴다. 이름은 목록에만 있다 */
  providerId: string | null;
  providerName?: string | null;
  modelId: string | null;
  modelName?: string | null;
  /** 마지막으로 저장한 버전 */
  currentVersion: number;
  /** 게시한 버전. 0 이면 게시 안 함 */
  publishedVersion: number;
  contents?: AiPromptContents;
  regDt: string | null;
  updDt: string | null;
}

/** AI 프롬프트 버전(VTAI_PROMPT_VERSION). 목록에는 contents 가 없다 */
export interface AiPromptVersion {
  promptId: string;
  version: number;
  /** CREATE, SAVE, RESTORE */
  versionAction: string;
  regId: string | null;
  regDt: string | null;
  publishedId: string | null;
  publishedDt: string | null;
  published: boolean;
  current: boolean;
  contents?: AiPromptContents;
}

export interface AiPromptForm {
  /** 비어 있으면 새로 만든다 */
  promptId: string;
  promptName: string;
  description: string;
  /** 수정할 때는 바꿀 수 없다 */
  promptType: AiPromptType;
  useYn: Yn;
  /** 이 Provider 의 모델로 요청할 때만 쓴다. 비우면 전체 */
  providerId: string;
  /** 이 모델로 요청할 때만 쓴다. 비우면 Provider 전체 */
  modelId: string;
  contents: Record<AiPromptLanguage, string>;
}

export function emptyAiPromptContents(): Record<AiPromptLanguage, string> {
  return { ko: '', en: '', ja: '', zh: '' };
}

export function newAiPromptForm(promptType: AiPromptType = 'select'): AiPromptForm {
  return { promptId: '', promptName: '', description: '', promptType, useYn: 'Y', providerId: '', modelId: '', contents: emptyAiPromptContents() };
}

/**
 * 프롬프트 복사: 같은 종류 / 적용 대상 / 내용으로 새 프롬프트를 만든다(저장해야 등록된다).
 * 원본을 사용 안 함으로 바꾸지 않도록 사용 여부는 N 으로 둔다
 */
export function copyAiPromptForm(form: AiPromptForm, promptName: string): AiPromptForm {
  return { ...form, promptId: '', promptName: promptName.slice(0, 255), useYn: 'N', contents: { ...form.contents } };
}

/** AI 모델 전체(프롬프트의 적용 대상 선택용) */
export async function fetchAiModelNames(): Promise<AiModel[]> {
  return (await pageRequest<AiModel>('/admin/ai/models', { page: 1, pageSize: 1000 })).list;
}

export async function fetchAiPrompts(searchValue = '', promptType = ''): Promise<AiPrompt[]> {
  return listRequest<AiPrompt>('/admin/ai/prompts', { searchValue: searchValue || undefined, promptType: promptType || undefined });
}

export async function fetchAiPrompt(promptId: string): Promise<AiPrompt> {
  return itemRequest<AiPrompt>(`/admin/ai/prompts/${encodeURIComponent(promptId)}`);
}

/** 기본값(서버의 sql-prompt_{언어}.md)의 언어별 내용 */
export async function fetchAiPromptDefaults(promptType: AiPromptType): Promise<AiPromptContents> {
  return itemRequest<AiPromptContents>('/admin/ai/prompts/defaults', { promptType });
}

export function aiPromptPayload(form: AiPromptForm, publish: boolean): Record<string, unknown> {
  return {
    promptId: form.promptId || undefined,
    promptName: form.promptName.trim(),
    description: form.description,
    promptType: form.promptType,
    useYn: form.useYn === 'Y',
    providerId: form.providerId,
    modelId: form.modelId,
    contents: JSON.stringify(form.contents),
    publish,
  };
}

/** 저장. 내용이 바뀌었으면 새 버전이 쌓인다. publish 면 그 버전을 바로 게시한다 */
export async function saveAiPrompt(form: AiPromptForm, publish = false): Promise<AiPrompt> {
  return (await request({ url: '/admin/ai/prompts', method: 'post', data: toForm(aiPromptPayload(form, publish)), loading: true })).item as AiPrompt;
}

/** 이력(버전)도 함께 지운다 */
export async function deleteAiPrompt(promptId: string): Promise<void> {
  await request({ url: `/admin/ai/prompts/${encodeURIComponent(promptId)}`, method: 'delete' });
}

/** 게시. version 을 주지 않으면 마지막으로 저장한 버전 */
export async function publishAiPrompt(promptId: string, version?: number): Promise<AiPrompt> {
  return (await request({ url: `/admin/ai/prompts/${encodeURIComponent(promptId)}/publish`, method: 'post', data: toForm({ version }) })).item as AiPrompt;
}

/** 버전 이력(최신 순, 내용 제외) */
export async function fetchAiPromptVersions(promptId: string): Promise<AiPromptVersion[]> {
  return listRequest<AiPromptVersion>(`/admin/ai/prompts/${encodeURIComponent(promptId)}/versions`);
}

export async function fetchAiPromptVersion(promptId: string, version: number): Promise<AiPromptVersion> {
  return itemRequest<AiPromptVersion>(`/admin/ai/prompts/${encodeURIComponent(promptId)}/versions/${version}`);
}

/** 이전 버전의 내용으로 새 버전을 만든다(게시는 따로 한다) */
export async function restoreAiPromptVersion(promptId: string, version: number): Promise<AiPrompt> {
  return (await request({ url: `/admin/ai/prompts/${encodeURIComponent(promptId)}/versions/${version}/restore`, method: 'post' })).item as AiPrompt;
}
