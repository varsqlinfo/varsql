import { appendFileSync } from 'node:fs';
import { setRequestObserver } from '@/http/axios';
import { currentApi, RECORD_FILE } from './support';

/* 모든 백엔드 요청을 기록한다(어느 API 함수가 어떤 Method / URL 을 불렀는지, 응답 상태와 결과 코드) */
setRequestObserver(({ config, status, data }) => {
  // 보낸 본문 모양
  const payload: unknown = config.data;
  const dataKind = payload == null ? '' : payload instanceof URLSearchParams ? 'form' : payload instanceof FormData ? 'multipart' : 'json';
  const dataKeys = payload instanceof URLSearchParams || payload instanceof FormData ? [...new Set([...payload.keys()])] : payload && typeof payload === 'object' ? Object.keys(payload) : [];
  const body = data as { header?: { resultCode?: number; messageCode?: string } } | undefined;
  appendFileSync(RECORD_FILE, `${JSON.stringify({
    api: currentApi(),
    method: String(config.method ?? 'get').toUpperCase(),
    baseURL: config.baseURL ?? '',
    url: config.url,
    params: config.params ? Object.keys(config.params) : [],
    dataKind,
    dataKeys,
    status,
    resultCode: body?.header?.resultCode,
    messageCode: body?.header?.messageCode,
  })}\n`);
});
