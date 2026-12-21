import type { PlanNode, PlanResult } from '@/pages/database/workspace/apis';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';
import { flattenPlan, PLAN_MAX_ROWS, planNumber, planViewModes, SqlPlanView, summarizePlan } from '@/pages/database/workspace/panels/SqlPlanView';
import { createWorkspaceStore } from '@/pages/database/workspace/store';

const tree: PlanNode[] = [
  {
    operation: 'SELECT STATEMENT',
    cost: 10,
    rows: 5,
    children: [
      {
        operation: 'HASH JOIN',
        cost: 10,
        rows: 5,
        children: [
          { operation: 'TABLE ACCESS FULL', object: 'SCOTT.T1', cost: 7, rows: 100, fullScan: true, detail: 'filter: NAME=\'a\'' },
          { operation: 'INDEX RANGE SCAN', object: 'SCOTT.IX_T2', cost: 2, rows: 3 },
        ],
      },
    ],
  },
];
const plan: PlanResult = { sql: 'select 1', dbType: 'ORACLE', nodes: tree, columns: ['ID', 'OPERATION'], rows: [{ ID: 0, OPERATION: 'SELECT STATEMENT' }], text: 'Plan hash value: 1' };

describe('실행계획 계산', () => {
  it('트리를 줄로 펴고 접은 단계 아래는 뺀다', () => {
    expect(flattenPlan(tree).map((row) => `${row.depth}:${row.node.operation}`)).toEqual(['0:SELECT STATEMENT', '1:HASH JOIN', '2:TABLE ACCESS FULL', '2:INDEX RANGE SCAN']);
    expect(flattenPlan(tree, new Set(['0.0'])).map((row) => row.node.operation)).toEqual(['SELECT STATEMENT', 'HASH JOIN']);
    expect(flattenPlan(tree)[1]).toMatchObject({ path: '0.0', hasChildren: true });
  });

  it('요약: 전체 읽기 수, 누적 비용이 아니라 자기 비용이 가장 큰 단계', () => {
    const summary = summarizePlan(tree);
    expect(summary).toMatchObject({ count: 4, fullScans: 1, maxCost: 10 });
    // 맨 위(누적 10)가 아니라 TABLE ACCESS FULL(자기 비용 7)
    expect(summary.heaviest).toBe('0.0.0');
    // 비용을 주지 않는 DB
    expect(summarizePlan([{ operation: 'TABLE SCAN', fullScan: true }])).toEqual({ count: 1, fullScans: 1, maxCost: null, heaviest: null });
  });

  it('있는 형태만 보기 방식으로 준다', () => {
    expect(planViewModes(plan)).toEqual(['tree', 'table', 'text']);
    expect(planViewModes({ sql: 's', text: 'plan' })).toEqual(['text']);
    expect(planViewModes({ sql: 's', nodes: [] })).toEqual([]);
    expect(planNumber(1234)).toBe('1,234');
    expect(planNumber(0.12345)).toBe('0.12');
    expect(planNumber(null)).toBe('');
  });
});

describe('실행계획 보기', () => {
  afterEach(cleanup);

  it('트리에 전체 읽기 / 비용 최대를 표시하고, 표 / 원문으로 바꿔 본다', () => {
    const onRerun = vi.fn();
    render(<SqlPlanView plans={[plan]} loading={false} error={null} analyzeSupported onRerun={onRerun} />);
    const rows = screen.getByTestId('plan-tree').querySelectorAll('tbody tr');
    expect(rows).toHaveLength(4);
    expect(rows[2].getAttribute('data-full-scan')).toBe('true');
    expect(rows[2].getAttribute('data-heaviest')).toBe('true');
    expect(rows[0].getAttribute('data-heaviest')).toBeNull();
    expect(screen.getByTestId('plan-full-scan').textContent).toContain('1');
    // 값이 없는 열(실제 행 / 시간)은 없다
    expect(screen.queryByText('실제 행')).toBeNull();
    expect(screen.getByText('예상 행')).toBeTruthy();

    // 접기
    fireEvent.click(screen.getAllByLabelText('접기')[1]);
    expect(screen.getByTestId('plan-tree').querySelectorAll('tbody tr')).toHaveLength(2);

    fireEvent.click(screen.getByRole('tab', { name: '표' }));
    expect(screen.getByTestId('plan-table').textContent).toContain('SELECT STATEMENT');
    fireEvent.click(screen.getByRole('tab', { name: '원문' }));
    expect(screen.getByTestId('plan-text').textContent).toBe('Plan hash value: 1');

    fireEvent.click(screen.getByText('실제 실행 계획', { selector: 'button' }));
    expect(onRerun).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByText('예상 계획 다시'));
    expect(onRerun).toHaveBeenLastCalledWith(false);
  });

  it('문장이 여럿이면 문장을 고르고, 실제 실행 계획을 지원하지 않으면 버튼이 없다', () => {
    render(<SqlPlanView plans={[{ sql: 'a', text: 'first' }, { sql: 'b', text: 'second' }]} loading={false} error={null} analyzeSupported={false} onRerun={vi.fn()} />);
    expect(screen.getByTestId('plan-text').textContent).toBe('first');
    fireEvent.click(screen.getByText('문장 2'));
    expect(screen.getByTestId('plan-text').textContent).toBe('second');
    expect(screen.queryByText('실제 실행 계획', { selector: 'button' })).toBeNull();
  });

  it('아주 큰 계획은 앞부분만 그린다', () => {
    const rows = Array.from({ length: PLAN_MAX_ROWS + 50 }, (_, index) => ({ ID: index }));
    const nodes = rows.map((row) => ({ operation: `STEP ${row.ID}` }));
    render(<SqlPlanView plans={[{ sql: 's', nodes, columns: ['ID'], rows }]} loading={false} error={null} analyzeSupported={false} onRerun={vi.fn()} />);
    expect(screen.getByTestId('plan-tree').querySelectorAll('tbody tr')).toHaveLength(PLAN_MAX_ROWS);
    expect(screen.getByTestId('plan-truncated').textContent).toContain(String(PLAN_MAX_ROWS + 50));
    fireEvent.click(screen.getByRole('tab', { name: '표' }));
    expect(screen.getByTestId('plan-table').querySelectorAll('tbody tr')).toHaveLength(PLAN_MAX_ROWS);
  });

  it('오류 / 구하는 중 / 빈 상태', () => {
    const { rerender } = render(<SqlPlanView plans={[]} loading={false} error="syntax error" analyzeSupported onRerun={vi.fn()} />);
    expect(screen.getByTestId('plan-error').textContent).toBe('syntax error');
    rerender(<SqlPlanView plans={[]} loading error={null} analyzeSupported onRerun={vi.fn()} />);
    expect(screen.getByText('실행계획을 구하는 중…')).toBeTruthy();
    rerender(<SqlPlanView plans={[]} loading={false} error={null} analyzeSupported onRerun={vi.fn()} />);
    expect(screen.queryByTestId('plan-view')).toBeNull();
  });
});

describe('실행계획 상태', () => {
  const info = { conuid: 'C1', vname: 'db', type: 'H2', limitSelectRow: 1000, maxExportCount: 1000, executionPlan: { supported: true, analyze: true } };

  it('계획을 구하면 결과를 두고 순번을 올린다. 같은 SQL 을 다시 구할 수 있게 요청을 기억한다', async () => {
    const explainSql = vi.fn().mockResolvedValue([plan]);
    const store = createWorkspaceStore(info as never, { executeSql: vi.fn(), cancelSql: vi.fn(), explainSql });
    await store.getState().explainSql('  select 1  ', { sqlParam: '{"a":"1"}', analyze: true });
    expect(explainSql).toHaveBeenCalledWith('C1', expect.objectContaining({ sql: 'select 1', sqlParam: '{"a":"1"}', analyze: true }));
    expect(store.getState()).toMatchObject({ plans: [plan], planLoading: false, planError: null, planSeq: 1, planRequest: { sql: 'select 1', sqlParam: '{"a":"1"}' } });
    // 빈 SQL 은 구하지 않는다
    await store.getState().explainSql('   ');
    expect(explainSql).toHaveBeenCalledTimes(1);
  });

  it('계획은 SQL 파일 탭마다 따로 둔다. 구하는 중에 탭을 옮겨도 구한 탭에 남는다', async () => {
    let finish: (plans: PlanResult[]) => void = () => {};
    const explainSql = vi.fn()
      .mockResolvedValueOnce([{ sql: 'a', text: 'plan A' }])
      .mockImplementationOnce(() => new Promise<PlanResult[]>((resolve) => {
        finish = resolve;
      }));
    const store = createWorkspaceStore(info as never, { executeSql: vi.fn(), cancelSql: vi.fn(), explainSql });
    store.getState().setResultKey('A');
    await store.getState().explainSql('select a', { key: 'A' });
    expect(store.getState().plans[0].text).toBe('plan A');

    // B 탭은 계획이 없다. A 로 돌아오면 A 의 계획과 요청이 그대로다
    store.getState().setResultKey('B');
    expect(store.getState()).toMatchObject({ plans: [], planError: null, planRequest: null });
    store.getState().setResultKey('A');
    expect(store.getState()).toMatchObject({ plans: [{ sql: 'a', text: 'plan A' }], planRequest: { sql: 'select a' } });

    // B 에서 구하는 중에 A 로 옮긴다 → A 화면은 그대로, 결과는 B 에 둔다
    store.getState().setResultKey('B');
    const pending = store.getState().explainSql('select b', { key: 'B' });
    expect(store.getState()).toMatchObject({ planLoading: true, planTarget: 'B' });
    store.getState().setResultKey('A');
    finish([{ sql: 'b', text: 'plan B' }]);
    await pending;
    expect(store.getState().plans[0].text).toBe('plan A');
    expect(store.getState()).toMatchObject({ planLoading: false, planTarget: null });
    store.getState().setResultKey('B');
    expect(store.getState().plans[0].text).toBe('plan B');

    // 탭을 닫으면 그 탭의 계획도 버린다
    store.getState().dropResults(['B']);
    expect(store.getState().plans).toEqual([]);
    store.getState().setResultKey('A');
    expect(store.getState().plans[0].text).toBe('plan A');
  });

  it('SQL 을 실행해도 실행계획은 구하지 않고, 계획을 구하는 중에도 SQL 실행은 된다', async () => {
    const explainSql = vi.fn(() => new Promise<PlanResult[]>(() => {}));
    const executeSql = vi.fn().mockResolvedValue([]);
    const store = createWorkspaceStore(info as never, { executeSql, cancelSql: vi.fn(), explainSql });
    await store.getState().runSql('select 1');
    expect(explainSql).not.toHaveBeenCalled();
    void store.getState().explainSql('select 1');
    expect(store.getState().planLoading).toBe(true);
    await store.getState().runSql('select 2');
    expect(executeSql).toHaveBeenCalledTimes(2);
    expect(store.getState().executing).toBe(false);
    // 구하는 중에는 겹쳐 구하지 않는다
    void store.getState().explainSql('select 3');
    expect(explainSql).toHaveBeenCalledTimes(1);
  });

  it('오류면 계획을 비우고 오류(문장 순번 포함)를 둔다', async () => {
    const explainSql = vi.fn().mockRejectedValue(new ApiError('Table &quot;X&quot; not found', { resultCode: 10000 } as never, { metadata: { errorLine: 1 } } as never));
    const store = createWorkspaceStore(info as never, { executeSql: vi.fn(), cancelSql: vi.fn(), explainSql });
    await store.getState().explainSql('select 1; select * from X');
    const state = store.getState();
    expect(state.plans).toEqual([]);
    expect(state.planError).toContain('2번째 문장');
    expect(state.planError).toContain('Table "X" not found');
    expect(state.planLoading).toBe(false);
  });
});
