import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';
import { checkRestart } from '@/pages/setup/apis';

const http = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/http/axios', () => http);

describe('설치 후 다시 시작 확인', () => {
  beforeEach(() => http.request.mockReset());

  it('설치 API 가 답하면 아직 다시 시작하지 않은 것이다', async () => {
    http.request.mockResolvedValue({ item: { installRoot: 'C:/varsql-home', isInstall: true } });
    expect(await checkRestart()).toBe('waiting');
  });

  it('설치된 서버는 로그인 필요(401) 또는 없음(404)으로 답한다', async () => {
    http.request.mockRejectedValueOnce(new ApiError('invalidLogin', { status: 500, resultCode: 401 }, null, 200));
    expect(await checkRestart()).toBe('installed');
    http.request.mockRejectedValueOnce(new ApiError('not found', { resultCode: 404 }, null, 404));
    expect(await checkRestart()).toBe('installed');
  });

  it('응답이 없거나 프록시 오류(502)면 아직 시작하는 중이다', async () => {
    http.request.mockRejectedValueOnce(new ApiError('Network Error', { resultCode: 500 }, null));
    expect(await checkRestart()).toBe('down');
    http.request.mockRejectedValueOnce(new ApiError('Bad Gateway', { resultCode: 502 }, null, 502));
    expect(await checkRestart()).toBe('down');
    http.request.mockRejectedValueOnce(new Error('unknown'));
    expect(await checkRestart()).toBe('down');
  });
});
