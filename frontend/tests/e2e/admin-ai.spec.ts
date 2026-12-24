import { expect, test } from '@playwright/test';
import { apiFind, runCrud, TAG } from './support';

interface Provider {
  providerId: string;
  providerCode: string;
  providerName: string;
  apiBaseUrl?: string;
  apiVersion?: string;
  sortOrder?: number;
  enabledYn?: boolean;
  description?: string;
  apiKeyYn?: boolean;
}

interface Model {
  modelId: string;
  providerId: string;
  modelCode: string;
  modelName: string;
  [key: string]: unknown;
}

const yes = (value: unknown) => value === 'Y';

test('관리자 > AI Provider 관리: 입력 → 저장 → 수정 → 삭제', async ({ page }) => {
  const code = `prov-${TAG}`;
  await runCrud<Provider>(page, {
    path: 'admin/ai/providers',
    detail: 'AI Provider 정보',
    search: '코드, 이름',
    rowText: code,
    input: { providerCode: code, providerName: `제공자 ${TAG}`, apiBaseUrl: 'https://api.example.invalid/v1', apiVersion: '2026-01-01', apiKey: `key-${TAG}`, sortOrder: '77', enabledYn: 'N', description: '설명 첫 줄\n둘째 줄' },
    change: { providerName: `바꾼 제공자 ${TAG}`, apiVersion: '', sortOrder: '5', enabledYn: 'Y', description: '바꾼 설명' },
    writeOnly: ['apiKey'],
    find: (p) => apiFind<Provider>(p, '/admin/ai/providers', (item) => item.providerCode === code, { searchValue: code }),
    check: (saved, values) => {
      expect(saved.providerName).toBe(values.providerName);
      expect(saved.apiBaseUrl ?? '').toBe(values.apiBaseUrl);
      expect(saved.apiVersion ?? '').toBe(values.apiVersion);
      expect(saved.sortOrder).toBe(Number(values.sortOrder));
      expect(saved.enabledYn).toBe(yes(values.enabledYn));
      expect(saved.description ?? '').toBe(values.description);
      // API Key 는 값이 아니라 저장 여부만 돌려준다
      expect(JSON.stringify(saved)).not.toContain(String(values.apiKey));
    },
  });
});

test('관리자 > AI 모델 관리: 입력 → 저장 → 수정 → 삭제', async ({ page }) => {
  const code = `model-${TAG}`;
  await runCrud<Model>(page, {
    path: 'admin/ai/models',
    detail: 'AI 모델 정보',
    search: '코드, 이름',
    rowText: code,
    input: {
      providerId: 'aiProviderOpenai',
      modelCode: code,
      modelName: `모델 ${TAG}`,
      sortOrder: '88',
      enabledYn: 'N',
      defaultYn: 'N',
      sqlEnabledYn: 'Y',
      supportsStructuredOutputYn: 'Y',
      maxOutputTokens: '2048',
      requestTimeoutMs: '45000',
      modelOptions: '{"temperature":0.2}',
      description: '모델 설명',
    },
    change: { modelName: `바꾼 모델 ${TAG}`, sortOrder: '3', enabledYn: 'Y', sqlEnabledYn: 'N', supportsStructuredOutputYn: 'N', maxOutputTokens: '', requestTimeoutMs: '60000', modelOptions: '', description: '' },
    find: (p) => apiFind<Model>(p, '/admin/ai/models', (item) => item.modelCode === code, { searchValue: code }),
    check: (saved, values) => {
      expect(saved.providerId).toBe(values.providerId);
      expect(saved.modelName).toBe(values.modelName);
      expect(saved.sortOrder).toBe(Number(values.sortOrder));
      expect(saved.enabledYn).toBe(yes(values.enabledYn));
      expect(saved.defaultYn).toBe(yes(values.defaultYn));
      expect(saved.sqlEnabledYn).toBe(yes(values.sqlEnabledYn));
      expect(saved.supportsStructuredOutputYn).toBe(yes(values.supportsStructuredOutputYn));
      expect(saved.maxOutputTokens ?? '').toBe(values.maxOutputTokens === '' ? '' : Number(values.maxOutputTokens));
      expect(saved.requestTimeoutMs).toBe(Number(values.requestTimeoutMs));
      // 옵션을 비우면 서버는 기본값 {} 로 저장한다(화면은 빈 칸으로 보여 준다)
      expect(saved.modelOptions ?? '').toBe(values.modelOptions === '' ? '{}' : values.modelOptions);
      expect(saved.description ?? '').toBe(values.description);
    },
  });
});
