import { beforeEach, describe, expect, it, vi } from 'vitest';

const request = vi.fn();
vi.mock('@/http/axios', async (original) => ({ ...(await original<typeof import('@/http/axios')>()), request: (...args: unknown[]) => request(...args) }));

describe('SQL 실행 / 취소 요청 식별자', () => {
  beforeEach(() => request.mockReset());

  it('실행과 취소가 같은 이름(requid$$)으로 보내야 서버가 실행 중인 SQL 을 찾아 취소한다', async () => {
    request.mockResolvedValue({ list: [] });
    const { cancelSql, executeSql } = await import('@/pages/database/workspace/apis');
    await executeSql('c1', { sql: 'select 1', limit: 100, requid: 'R1' }).catch(() => undefined);
    await cancelSql('c1', 'R1');
    const sent = request.mock.calls.map(([config]) => (config as { data: URLSearchParams }).data.get('requid$$'));
    expect(sent).toEqual(['R1', 'R1']);
  });
});
