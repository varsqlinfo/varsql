import { appendFileSync } from 'node:fs';
import { rawRequest } from '@/http/axios';
import { currentApi, RECORD_FILE } from './support';

/* 모든 백엔드 요청을 기록한다(어느 API 함수가 어떤 Method / URL 을 불렀는지, 응답 상태와 결과 코드) */
rawRequest.interceptors.request.use((config) => {
  // 보내기 전의 본문 모양(axios 가 문자열로 바꾸기 전)
  const payload: unknown = config.data;
  (config as { itBody?: { kind: string; keys: string[] } }).itBody = {
    kind: payload == null ? '' : payload instanceof URLSearchParams ? 'form' : payload instanceof FormData ? 'multipart' : 'json',
    keys: payload instanceof URLSearchParams || payload instanceof FormData ? [...new Set([...payload.keys()])] : payload && typeof payload === 'object' ? Object.keys(payload) : [],
  };
  return config;
});

function record(config: Record<string, unknown> | undefined, status: number | undefined, data: unknown): void {
  if (!config) return;
  const body = data as { header?: { resultCode?: number; messageCode?: string } } | undefined;
  const sent = (config.itBody ?? { kind: '', keys: [] }) as { kind: string; keys: string[] };
  appendFileSync(RECORD_FILE, `${JSON.stringify({
    api: currentApi(),
    method: String(config.method ?? 'get').toUpperCase(),
    baseURL: config.baseURL ?? '',
    url: config.url,
    params: config.params ? Object.keys(config.params as object) : [],
    dataKind: sent.kind,
    dataKeys: sent.keys,
    status,
    resultCode: body?.header?.resultCode,
    messageCode: body?.header?.messageCode,
  })}\n`);
}

rawRequest.interceptors.response.use(
  (response) => {
    record(response.config as never, response.status, response.data);
    return response;
  },
  (error: { config?: Record<string, unknown>; response?: { status?: number; data?: unknown } }) => {
    record(error.config, error.response?.status, error.response?.data);
    return Promise.reject(error);
  },
);
