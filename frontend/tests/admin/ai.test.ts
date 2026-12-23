import { describe, expect, it } from 'vitest';
import { ADMIN_MENUS } from '@/pages/admin';
import { aiModelPayload, aiProviderPayload, newAiModelForm, newAiProviderForm } from '@/pages/admin/aiApis';
import { isJsonObjectText, validateAiModel } from '@/pages/admin/pages/AiModelsPage';
import { validateAiProvider } from '@/pages/admin/pages/AiProvidersPage';

describe('관리자 메뉴', () => {
  it('AI 설정 메뉴가 있다', () => {
    const group = ADMIN_MENUS.find((menu) => menu.label === 'AI 설정');
    expect(group && 'items' in group ? group.items.map((item) => item.to) : []).toEqual(['/admin/ai/providers', '/admin/ai/models', '/admin/ai/prompts']);
  });
});

describe('validateAiProvider', () => {
  it('코드와 이름은 필수, 코드는 영문 / 숫자 / - / _', () => {
    expect(Object.keys(validateAiProvider(newAiProviderForm())).sort()).toEqual(['providerCode', 'providerName']);
    const form = { ...newAiProviderForm(), providerCode: 'open ai', providerName: 'OpenAI' };
    expect(validateAiProvider(form).providerCode).toBeDefined();
    expect(validateAiProvider({ ...form, providerCode: 'open-ai_1' })).toEqual({});
  });

  it('길이와 정렬순서', () => {
    const form = { ...newAiProviderForm(), providerCode: 'a', providerName: 'A' };
    expect(validateAiProvider({ ...form, apiKey: 'k'.repeat(1001) }).apiKey).toBeDefined();
    expect(validateAiProvider({ ...form, sortOrder: '-1' }).sortOrder).toBeDefined();
    expect(validateAiProvider({ ...form, sortOrder: '1.5' }).sortOrder).toBeDefined();
    expect(validateAiProvider({ ...form, sortOrder: '3' })).toEqual({});
  });
});

describe('aiProviderPayload', () => {
  it('새로 만들 때는 입력한 API Key 를 보낸다', () => {
    const payload = aiProviderPayload({ ...newAiProviderForm(), providerCode: ' a ', providerName: 'A', apiKey: 'key' });
    expect(payload).toMatchObject({ providerId: undefined, providerCode: 'a', apiKeyChange: true, apiKey: 'key', enabledYn: true, sortOrder: undefined });
  });

  it('수정에서 변경을 고르지 않으면 API Key 를 보내지 않는다', () => {
    const form = { ...newAiProviderForm(), providerId: 'p1', providerCode: 'a', providerName: 'A', apiKey: 'typed', sortOrder: '2', enabledYn: 'N' as const };
    expect(aiProviderPayload(form)).toMatchObject({ providerId: 'p1', apiKeyChange: false, apiKey: '', sortOrder: 2, enabledYn: false });
    expect(aiProviderPayload({ ...form, apiKeyChange: true })).toMatchObject({ apiKeyChange: true, apiKey: 'typed' });
  });
});

describe('validateAiModel', () => {
  const valid = { ...newAiModelForm('p1'), modelCode: 'models/gemini-1.5-pro', modelName: 'Gemini' };

  it('Provider, 코드, 이름은 필수', () => {
    expect(Object.keys(validateAiModel(newAiModelForm())).sort()).toEqual(['modelCode', 'modelName', 'providerId']);
    expect(validateAiModel(valid)).toEqual({});
  });

  it('코드에 공백 불가, 기본 모델은 사용 안 함 불가', () => {
    expect(validateAiModel({ ...valid, modelCode: 'gpt 4o' }).modelCode).toBeDefined();
    expect(validateAiModel({ ...valid, defaultYn: 'Y', enabledYn: 'N' }).enabledYn).toBeDefined();
    expect(validateAiModel({ ...valid, defaultYn: 'Y', enabledYn: 'Y' })).toEqual({});
  });

  it('숫자와 모델 옵션', () => {
    expect(validateAiModel({ ...valid, maxOutputTokens: '0' }).maxOutputTokens).toBeDefined();
    expect(validateAiModel({ ...valid, requestTimeoutMs: 'abc' }).requestTimeoutMs).toBeDefined();
    expect(validateAiModel({ ...valid, modelOptions: '[1,2]' }).modelOptions).toBeDefined();
    expect(validateAiModel({ ...valid, modelOptions: '{"temperature":0.2}', maxOutputTokens: '4096' })).toEqual({});
  });

  it('isJsonObjectText', () => {
    expect(isJsonObjectText('')).toBe(true);
    expect(isJsonObjectText('{}')).toBe(true);
    expect(isJsonObjectText('"text"')).toBe(false);
    expect(isJsonObjectText('null')).toBe(false);
    expect(isJsonObjectText('{bad')).toBe(false);
  });
});

describe('aiModelPayload', () => {
  it('Y/N 은 boolean, 빈 숫자는 보내지 않는다', () => {
    const payload = aiModelPayload({ ...newAiModelForm('p1'), modelCode: ' m ', modelName: 'M', defaultYn: 'Y', maxOutputTokens: '100', modelOptions: ' {"a":1} ' });
    expect(payload).toMatchObject({ modelId: undefined, providerId: 'p1', modelCode: 'm', enabledYn: true, defaultYn: true, sqlEnabledYn: false, maxOutputTokens: 100, sortOrder: undefined, requestTimeoutMs: undefined, modelOptions: '{"a":1}' });
  });
});
