import { describe, expect, it, vi } from 'vitest';
import { createWorkspaceStore, MAX_SELECT_HISTORY } from '@/pages/database/workspace/store';

const info = { conuid: 'C1', vname: 'db', type: 'H2', limitSelectRow: 100, maxExportCount: 1000, screenConfigInfo: { schema: 'PUBLIC', schemaList: ['PUBLIC'] } };
const grid = (value: number) => ({ resultType: 'success', resultCnt: 1, endtime: 1000 + value, column: [{ key: 'A', label: 'A' }], data: [{ A: value }] });
const update = { resultType: 'success', resultCnt: 3, resultMessage: '3 rows' };

describe('조회 이력(결과 패널의 이력)', () => {
  it('조회 결과만 최근 것부터 10개까지 두고, 고르면 그때의 결과를 다시 보여 준다', async () => {
    const executeSql = vi.fn();
    const store = createWorkspaceStore(info as never, { executeSql, cancelSql: vi.fn() });

    // 변경 문장은 이력에 넣지 않는다
    executeSql.mockResolvedValueOnce([update]);
    await store.getState().runSql('update t set a = 1');
    expect(store.getState().selectHistory).toEqual([]);

    for (let index = 1; index <= MAX_SELECT_HISTORY + 2; index += 1) {
      executeSql.mockResolvedValueOnce([grid(index)]);
      await store.getState().runSql(`select ${index}`);
    }
    const history = store.getState().selectHistory;
    expect(history).toHaveLength(MAX_SELECT_HISTORY);
    // 최근 것이 앞, 오래된 것은 밀려난다
    expect(history[0].sql).toBe('select 12');
    expect(history.at(-1)?.sql).toBe('select 3');
    expect(new Set(history.map((entry) => entry.id)).size).toBe(MAX_SELECT_HISTORY);

    // 고르면 다시 실행하지 않고 그 결과를 보여 준다
    const calls = executeSql.mock.calls.length;
    store.getState().showSelectHistory(history[4].id);
    expect(store.getState().results).toEqual([history[4].result]);
    expect(store.getState().activeResult).toBe(0);
    expect(executeSql.mock.calls.length).toBe(calls);

    store.getState().clearSelectHistory();
    expect(store.getState().selectHistory).toEqual([]);
  });

  it('여러 문장을 실행하면 조회 결과마다 한 건씩(몇 번째 문장인지 함께) 남긴다', async () => {
    const executeSql = vi.fn().mockResolvedValue([grid(1), update, grid(2)]);
    const store = createWorkspaceStore(info as never, { executeSql, cancelSql: vi.fn() });
    await store.getState().runSql('select 1; update t set a = 1; select 2');
    const history = store.getState().selectHistory;
    expect(history.map((entry) => entry.seq)).toEqual([3, 1]);
    expect(history[0].result.data).toEqual([{ A: 2 }]);
  });

  it('실패한 실행은 이력에 넣지 않는다', async () => {
    const executeSql = vi.fn().mockRejectedValue(new Error('boom'));
    const store = createWorkspaceStore(info as never, { executeSql, cancelSql: vi.fn() });
    await store.getState().runSql('select x');
    expect(store.getState().selectHistory).toEqual([]);
  });
});
