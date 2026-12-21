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
