import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';

const request = vi.fn();
const sendOnLeave = vi.fn();
vi.mock('@/http/axios', async (original) => ({
  ...(await original<typeof import('@/http/axios')>()),
  request: (...args: unknown[]) => request(...args),
  sendOnLeave: (...args: unknown[]) => sendOnLeave(...args),
}));

const running = { item: { jobStatus: 'running', requid: 'R1', elapsed: 1500 }, list: null };
const sent = () => request.mock.calls.map(([config]) => config as { url: string; data: URLSearchParams });

describe('SQL 실행 · 결과 분리', () => {
  beforeEach(() => {
    request.mockReset();
    sendOnLeave.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it('금방 끝난 SQL 은 실행 요청 한 번으로 결과를 받는다', async () => {
    request.mockResolvedValue({ item: null, list: [{ viewType: 'grid' }] });
    const { executeSql } = await import('@/pages/database/workspace/apis');

    const results = await executeSql('c1', { sql: 'select 1', limit: 100, requid: 'R1' });

    expect(results).toHaveLength(1);
    expect(request).toHaveBeenCalledTimes(1);
    expect(sent()[0].data.get('async')).toBe('true');
  });

  it('실행 중이면 같은 요청 ID 로 끝날 때까지 결과를 물어본다', async () => {
    request.mockResolvedValueOnce(running).mockResolvedValueOnce(running).mockResolvedValueOnce({ item: null, list: [{ viewType: 'grid' }, { viewType: 'msg' }] });
    const { executeSql } = await import('@/pages/database/workspace/apis');

    const results = await executeSql('c1', { sql: 'select 1', limit: 100, requid: 'R1' });

    expect(results).toHaveLength(2);
    expect(sent().map((config) => config.url)).toEqual(['/databases/c1/sql/execute', '/databases/c1/sql/execute/result', '/databases/c1/sql/execute/result']);
    expect(sent()[1].data.get('requid$$')).toBe('R1');
    expect(sent()[1].data.get('sql')).toBeNull();
  });

  it('결과를 묻다가 받은 SQL 오류는 그대로 알린다', async () => {
    const sqlError = new ApiError('ORA-00942', { resultCode: 10000 }, { metadata: { errorLine: 0 } }, 200);
    request.mockResolvedValueOnce(running).mockRejectedValueOnce(sqlError);
    const { executeSql } = await import('@/pages/database/workspace/apis');

    await expect(executeSql('c1', { sql: 'select 1', limit: 100, requid: 'R1' })).rejects.toBe(sqlError);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('통신이 잠깐 끊기면 다시 물어보고, 계속 안 되면 오류로 끝낸다', async () => {
    vi.useFakeTimers();
    const network = new ApiError('Network Error', { resultCode: 500 }, null);
    const { executeSql, RESULT_RETRY } = await import('@/pages/database/workspace/apis');

    // 한 번 끊겼다가 이어진다
    request.mockResolvedValueOnce(running).mockRejectedValueOnce(network).mockResolvedValueOnce({ item: null, list: [] });
    const recovered = executeSql('c1', { sql: 'select 1', limit: 100, requid: 'R1' });
    await vi.advanceTimersByTimeAsync(RESULT_RETRY.delay);
    await expect(recovered).resolves.toEqual([]);

    // 계속 끊겨 있다
    request.mockReset();
    request.mockResolvedValueOnce(running).mockRejectedValue(network);
    const failed = executeSql('c1', { sql: 'select 1', limit: 100, requid: 'R2' });
    const assertion = expect(failed).rejects.toBe(network);
    await vi.advanceTimersByTimeAsync(RESULT_RETRY.delay * RESULT_RETRY.count);
    await assertion;
    expect(request).toHaveBeenCalledTimes(1 + RESULT_RETRY.count + 1);
  });

  it('화면을 떠날 때의 취소는 실행과 같은 요청 ID 를 보낸다', async () => {
    const { cancelSqlOnLeave } = await import('@/pages/database/workspace/apis');

    cancelSqlOnLeave('c1', 'R1');

    const [config] = sendOnLeave.mock.calls[0] as [{ url: string; data: URLSearchParams }];
    expect(config.url).toBe('/databases/c1/sql/cancel');
    expect(config.data.get('requid$$')).toBe('R1');
  });
});
