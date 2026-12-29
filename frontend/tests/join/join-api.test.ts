import { beforeEach, describe, expect, it, vi } from 'vitest';
import { join } from '@/pages/join/apis';

const http = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/http/axios', () => ({ request: http.request, toForm: (data: Record<string, unknown>) => data }));
vi.mock('@/common/i18n', () => ({ getLang: () => 'ko' }));

describe('join', () => {
  beforeEach(() => {
    http.request.mockReset();
    http.request.mockResolvedValue({});
  });

  it('가입 화면의 언어를 함께 보낸다(없으면 로그인 뒤 영어로 바뀐다)', async () => {
    await join({ uid: 'u1', uname: '사용자', uemail: 'u1@varsql.test', upw: 'pw', confirmUpw: 'pw' });
    expect(http.request).toHaveBeenCalledWith(expect.objectContaining({ url: '/join', method: 'post', data: expect.objectContaining({ uid: 'u1', lang: 'ko' }) }));
  });
});
