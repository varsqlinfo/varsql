import type { SqlResult, WorkspaceInfo } from '@/pages/database/workspace/apis';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';
import { createWorkspaceStore, limitOptions } from '@/pages/database/workspace/store';

const info: WorkspaceInfo = { conuid: 'c1', vname: 'db', type: 'H2', limitSelectRow: 500, maxExportCount: 1000 };

describe('작업 공간 상태', () => {
  it('실행 로그: 문장마다 남기고 최근 것이 위, 오류는 실패로 SQL 과 함께', async () => {
    const executeSql = vi.fn()
      .mockResolvedValueOnce([
        { column: [{ no: 1, key: 'A', label: 'A' }], data: [{ A: 1 }], resultCnt: 1, delay: 0.01, endtime: 1000 },
        { resultMessage: '1 SECOND : 2건 변경', endtime: 2000 },
      ])
      .mockRejectedValueOnce(new ApiError('구문 오류', { resultCode: 10000 }, { metadata: { errorLine: 0 } }));
    const store = createWorkspaceStore(info, { executeSql, cancelSql: vi.fn() });

    await store.getState().runSql('select 1; update t set a=1');
    expect(store.getState().runSeq).toBe(1);
    expect(store.getState().logs.map((log) => [log.ok, log.message])).toEqual([[true, '1 SECOND : 2건 변경'], [true, '1건 조회 (0.01초)']]);

    await store.getState().runSql('selec x');
    const [last] = store.getState().logs;
    expect(last.ok).toBe(false);
    expect(last.sql).toBe('selec x');
    expect(store.getState().logs).toHaveLength(3);

    store.getState().clearLogs();
    expect(store.getState().logs).toEqual([]);
  });

  it('SQL 실행 결과를 담고 실행 요청 id 와 limit 을 보낸다', async () => {
    const results: SqlResult[] = [{ resultCnt: 1, column: [{ no: 1, key: 'ID', label: 'ID' }], data: [{ ID: 1 }] }];
    const executeSql = vi.fn().mockResolvedValue(results);
    const store = createWorkspaceStore(info, { executeSql, cancelSql: vi.fn() });

    await store.getState().runSql('  select 1  ');

    expect(executeSql).toHaveBeenCalledWith('c1', expect.objectContaining({ sql: 'select 1', limit: 100 }));
    expect(executeSql.mock.calls[0][1].requid).toMatch(/\w+/);
    expect(store.getState().results).toEqual(results);
    expect(store.getState().executing).toBe(false);
    expect(store.getState().error).toBeNull();
  });

  it('LIMIT 선택(기존: 100 기본, 최대 조회 건수까지)', async () => {
    expect(limitOptions(500)).toEqual([100, 500]);
    expect(limitOptions(3000)).toEqual([100, 500, 1000, 3000]);
    expect(limitOptions(50)).toEqual([50]);
    expect(limitOptions(0)).toEqual([100, 500, 1000]);
    const executeSql = vi.fn().mockResolvedValue([]);
    const store = createWorkspaceStore(info, { executeSql, cancelSql: vi.fn() });
    store.getState().setLimit(500);
    await store.getState().runSql('select 1');
    expect(executeSql).toHaveBeenCalledWith('c1', expect.objectContaining({ limit: 500 }));
    store.getState().setLimit(99999);
    expect(store.getState().limit).toBe(500);
  });

  it('빈 SQL 은 실행하지 않는다', async () => {
    const executeSql = vi.fn();
    const store = createWorkspaceStore(info, { executeSql, cancelSql: vi.fn() });
    await store.getState().runSql('   ');
    expect(executeSql).not.toHaveBeenCalled();
  });

  it('오류면 메시지와 오류 문장 순번을 남기고 이전 결과를 지운다', async () => {
    const executeSql = vi.fn()
      .mockResolvedValueOnce([{ resultCnt: 1 }])
      .mockRejectedValueOnce(new ApiError('Table not found', { resultCode: 10000 }, { metadata: { errorLine: 2 } }));
    const store = createWorkspaceStore(info, { executeSql, cancelSql: vi.fn() });

    await store.getState().runSql('select 1');
    await store.getState().runSql('select 1\nfrom nothing');

    expect(store.getState().results).toEqual([]);
    expect(store.getState().error).toEqual({ message: 'Table not found', statementIndex: 2 });
  });

  it('실행 중이면 같은 요청 id 로 취소한다', async () => {
    let resolve: (value: SqlResult[]) => void = () => {};
    const executeSql = vi.fn().mockImplementation(() => new Promise<SqlResult[]>((r) => {
      resolve = r;
    }));
    const cancelSql = vi.fn().mockResolvedValue(undefined);
    const store = createWorkspaceStore(info, { executeSql, cancelSql });

    const running = store.getState().runSql('select 1');
    expect(store.getState().executing).toBe(true);
    await store.getState().cancel();
    expect(cancelSql).toHaveBeenCalledWith('c1', executeSql.mock.calls[0][1].requid);

    resolve([]);
    await running;
    expect(store.getState().executing).toBe(false);
    await store.getState().cancel();
    expect(cancelSql).toHaveBeenCalledTimes(1);
  });
});
