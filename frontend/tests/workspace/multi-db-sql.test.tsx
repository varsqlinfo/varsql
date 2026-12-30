import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

// 그리드 대신 행 수만 보여 준다
vi.mock('@daracl/grid-react', () => ({
  DaraGrid: ({ items }: { items: unknown[] }) => <div data-testid="grid">{`rows:${items.length}`}</div>,
}));
vi.mock('@daracl/grid/dist/daracl.grid.css', () => ({}));
// 편집기 대신 textarea
vi.mock('@/common/components/SqlEditor/LazyCodeViewer', () => ({
  LazyCodeViewer: ({ value, onChange, label }: { value: string; onChange?: (v: string) => void; label: string }) => (
    <textarea aria-label={label} value={value} onChange={(e) => onChange?.(e.target.value)} />
  ),
}));
const savePreference = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock('@/pages/database/workspace/apis/tools', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchMultiDbInfo: vi.fn().mockResolvedValue({
    settingInfo: '{"sql":"select 1","conuids":["A"],"keep":"x"}',
    dblist: [{ conuid: 'A', type: 'H2', name: 'db-a' }, { conuid: 'B', type: 'H2', name: 'db-b' }],
  }),
  savePreference,
}));
const executeSql = vi.hoisted(() => vi.fn());
vi.mock('@/pages/database/workspace/apis', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  executeSql,
}));

const { buildMultiDbLayout, equalizeResults, findResultSplit, MultiDbSqlDialog, resultPanelId } = await import('@/pages/database/workspace/tools/MultiDbSqlDialog');
const { LayoutView } = await import('@daracl/layout');

const A = { conuid: 'A', type: 'H2', name: 'db-a' };
const B = { conuid: 'B', type: 'H2', name: 'db-b' };

describe('여러 DB 에 SQL 실행(@daracl/layout)', () => {
  it('기본 레이아웃: 위 SQL, 아래 DB 별 결과를 가로로. 지금 DB 결과는 닫을 수 없다', () => {
    expect(buildMultiDbLayout([], 'A')).toMatchObject({ root: { type: 'stack', children: [{ component: 'mdbSql' }] } });
    const layout = buildMultiDbLayout([A, B], 'A') as { root: { type: string; children: { type: string; children: { children: { id: string; closable: boolean; state: unknown }[] }[] }[] } };
    expect(layout.root.type).toBe('column');
    const row = layout.root.children[1];
    expect(row.type).toBe('row');
    expect(row.children.map((stack) => stack.children[0])).toMatchObject([
      { id: 'mdbResult-A', closable: false, state: { conuid: 'A' } },
      { id: 'mdbResult-B', closable: true, state: { conuid: 'B' } },
    ]);
  });

  it('결과 패널을 넣거나 빼면 결과 패널 크기를 같게 맞춘다(마지막 패널만 반씩 작아지지 않게)', () => {
    const C = { conuid: 'C', type: 'H2', name: 'db-c' };
    const D = { conuid: 'D', type: 'H2', name: 'db-d' };
    const host = document.createElement('div');
    document.body.append(host);
    const layout = new LayoutView(host, buildMultiDbLayout([A, B], 'A') as never);
    const sizes = () => {
      const split = findResultSplit(layout.getConfig().root);
      const find = (node: { id: string; children?: unknown[] }): { children: { size?: number }[] } | null => {
        if (node.id === split?.id) return node as never;
        for (const child of (node.children ?? []) as { id: string }[]) {
          const found = find(child);
          if (found) return found;
        }
        return null;
      };
      return find(layout.getConfig().root as never)?.children.map((child) => Math.round((child.size ?? 0) * 100) / 100) ?? [];
    };
    // 마지막 패널 오른쪽에 넣으면 마지막 자리만 반으로 나뉜다 → 같게
    for (const db of [C, D]) {
      const last = layout.findPanels('mdbResult').at(-1)!;
      layout.addPanel({ id: resultPanelId(db.conuid), component: 'mdbResult', title: db.name, state: { conuid: db.conuid } }, { targetId: last.id, position: 'right' });
      equalizeResults(layout);
    }
    expect(sizes()).toEqual([25, 25, 25, 25]);
    layout.removePanel(resultPanelId('B'));
    equalizeResults(layout);
    expect(sizes()).toEqual([33.33, 33.33, 33.33]);
    layout.destroy();
    host.remove();
  });

  it('DB 를 고르면 결과 패널이 생기고 풀면 없어진다. 실행 결과는 패널마다 나온다', async () => {
    executeSql.mockImplementation(async (id: string) => (id === 'A'
      ? [{ column: [{ no: 1, label: 'X', key: 'X' }], data: [{ X: 1 }, { X: 2 }], resultCnt: 2 }]
      : Promise.reject(new Error('B 실패'))));
    render(<MultiDbSqlDialog conuid="A" open onClose={() => undefined} limit={100} />);
    await screen.findByRole('textbox', { name: 'SQL' });
    expect(await screen.findByRole('region', { name: 'db-a' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'db-b' })).toBeNull();

    await userEvent.click(screen.getByRole('checkbox', { name: /db-b/ }));
    expect(await screen.findByRole('region', { name: 'db-b' })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /^실행/ }));
    expect(await screen.findByText('2 건')).toBeTruthy();
    expect(await screen.findByText('B 실패')).toBeTruthy();
    expect(executeSql.mock.calls.map((call) => call[0])).toEqual(['A', 'B']);
    // 다른 설정 값은 그대로 두고 sql / conuids 를 저장
    const saved = savePreference.mock.calls.map((call) => JSON.parse(call[2] as string)).find((value) => value.conuids);
    expect(saved).toMatchObject({ sql: 'select 1', conuids: ['A', 'B'], keep: 'x' });

    await userEvent.click(screen.getByRole('checkbox', { name: /db-b/ }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'db-b' })).toBeNull());
  });

  it('편집기에서 Ctrl+Enter 로 실행한다', async () => {
    executeSql.mockClear();
    executeSql.mockResolvedValue([{ resultCnt: 0, resultMessage: 'ok' }]);
    render(<MultiDbSqlDialog conuid="A" open onClose={() => undefined} limit={100} />);
    const editor = await screen.findByRole('textbox', { name: 'SQL' });
    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true });
    expect(executeSql).toHaveBeenCalledTimes(1);
  });
});
