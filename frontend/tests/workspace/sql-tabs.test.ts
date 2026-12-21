import type * as fileApi from '@/pages/database/workspace/sqlFileApis';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSqlTabStore, isDirty, moveItem, parseCursor, validateSqlTitle } from '@/pages/database/workspace/sqlTabs';

type Deps = typeof fileApi;

function tabItem(sqlId: string, extra: Partial<fileApi.SqlFileTabItem> = {}): fileApi.SqlFileTabItem {
  return { sqlId, prevSqlId: null, viewYn: false, sqlTitle: `${sqlId}.sql`, sqlCont: `select '${sqlId}'`, sqlParam: null, editorCursor: null, ...extra };
}

function mockDeps(): { [K in keyof Deps]: ReturnType<typeof vi.fn> } {
  return {
    fetchSqlFileTabs: vi.fn().mockResolvedValue([tabItem('A'), tabItem('B', { viewYn: true, editorCursor: '{"lineNumber":3,"column":2}' }), tabItem('C')]),
    fetchSqlFileList: vi.fn(),
    fetchSqlFileDetail: vi.fn(),
    createSqlFile: vi.fn().mockResolvedValue('NEW'),
    saveSqlContent: vi.fn().mockResolvedValue(undefined),
    saveAllSqlContent: vi.fn().mockResolvedValue(undefined),
    renameSqlFile: vi.fn().mockResolvedValue(undefined),
    addSqlTab: vi.fn().mockResolvedValue(undefined),
    viewSqlTab: vi.fn().mockResolvedValue(undefined),
    moveSqlTab: vi.fn().mockResolvedValue(undefined),
    closeSqlTab: vi.fn().mockResolvedValue(undefined),
    deleteSqlFile: vi.fn().mockResolvedValue(undefined),
  };
}

describe('SQL 파일 탭 도우미', () => {
  it('커서, 이름, 순서 바꾸기', () => {
    expect(parseCursor('{"lineNumber":3,"column":2}')).toEqual({ lineNumber: 3, column: 2 });
    expect(parseCursor('null')).toBeNull();
    expect(parseCursor('{bad')).toBeNull();
    expect(validateSqlTitle(' ')).toBe('파일 이름을 입력하세요.');
    expect(validateSqlTitle('a'.repeat(1001))).toMatch(/1000자/);
    expect(validateSqlTitle('조회.sql')).toBeUndefined();
    expect(moveItem(['A', 'B', 'C'], 0, 2)).toEqual(['B', 'C', 'A']);
    expect(isDirty({ content: 'a', savedContent: 'b' })).toBe(true);
  });
});

describe('SQL 파일 탭 store', () => {
  let deps: ReturnType<typeof mockDeps>;
  let closed: string[][];
  const create = () => createSqlTabStore('CONN', deps as unknown as Deps, (ids) => closed.push(ids));

  beforeEach(() => {
    deps = mockDeps();
    closed = [];
  });

  it('열린 탭을 서버 순서대로 읽고 마지막으로 본 탭을 연다', async () => {
    const store = create();
    await store.getState().load();
    const state = store.getState();
    expect(state.status).toBe('ready');
    expect(state.tabs.map((tab) => tab.sqlId)).toEqual(['A', 'B', 'C']);
    expect(state.activeId).toBe('B');
    expect(state.tabs[1].initialCursor).toEqual({ lineNumber: 3, column: 2 });
  });

  it('탭을 바꾸면 viewTab 을 보내고, 변경 / 저장 상태를 관리한다', async () => {
    const store = create();
    await store.getState().load();
    store.getState().activate('A');
    expect(store.getState().activeId).toBe('A');
    await vi.waitFor(() => expect(deps.viewSqlTab).toHaveBeenCalledWith('CONN', 'A'));

    store.getState().setContent('A', 'select 1');
    store.getState().setCursor('A', { lineNumber: 1, column: 9 });
    expect(isDirty(store.getState().tabs[0])).toBe(true);
    await store.getState().save();
    expect(deps.saveSqlContent).toHaveBeenCalledWith('CONN', 'A', 'select 1', { lineNumber: 1, column: 9 }, '{}');
    expect(isDirty(store.getState().tabs[0])).toBe(false);
  });

  it('모두 저장은 바뀐 파일만, 기존 파라미터와 함께 보낸다', async () => {
    deps.fetchSqlFileTabs.mockResolvedValue([tabItem('A', { sqlParam: '{"id":"1"}' }), tabItem('B')]);
    const store = create();
    await store.getState().load();
    store.getState().setContent('A', 'x');
    await store.getState().saveAll();
    expect(deps.saveAllSqlContent).toHaveBeenCalledWith('CONN', [{ sqlId: 'A', sqlCont: 'x', sqlParam: '{"id":"1"}', cursor: undefined }]);
    expect(store.getState().tabs.some(isDirty)).toBe(false);
  });

  it('새 파일은 만든 뒤 마지막 탭 뒤에 탭으로 연다', async () => {
    const store = create();
    await store.getState().load();
    await store.getState().createFile('  새 조회.sql ');
    expect(deps.createSqlFile).toHaveBeenCalledWith('CONN', '새 조회.sql', 'C');
    expect(deps.addSqlTab).toHaveBeenCalledWith('CONN', 'NEW', 'C');
    expect(store.getState().activeId).toBe('NEW');
    expect(store.getState().tabs.at(-1)?.sqlTitle).toBe('새 조회.sql');
  });

  it('목록에서 연 파일은 이미 열려 있으면 그 탭으로, 아니면 상세를 읽어 탭을 추가한다', async () => {
    deps.fetchSqlFileDetail.mockResolvedValue({ sqlId: 'D', sqlTitle: 'D.sql', sqlCont: 'select 4', sqlParam: null, editorCursor: null });
    const store = create();
    await store.getState().load();
    await store.getState().openFile('A');
    expect(deps.fetchSqlFileDetail).not.toHaveBeenCalled();
    expect(store.getState().activeId).toBe('A');
    await store.getState().openFile('D');
    expect(deps.addSqlTab).toHaveBeenCalledWith('CONN', 'D', 'C');
    expect(store.getState().tabs.at(-1)).toMatchObject({ sqlId: 'D', content: 'select 4' });
  });

  it('순서 바꾸기: 앞 탭과 (맨 앞이면) 원래 첫 탭을 보낸다', async () => {
    const store = create();
    await store.getState().load();
    await store.getState().move('A', 2);
    expect(store.getState().tabs.map((tab) => tab.sqlId)).toEqual(['B', 'C', 'A']);
    expect(deps.moveSqlTab).toHaveBeenLastCalledWith('CONN', 'A', 'C', undefined);
    await store.getState().move('A', 0);
    expect(store.getState().tabs.map((tab) => tab.sqlId)).toEqual(['A', 'B', 'C']);
    expect(deps.moveSqlTab).toHaveBeenLastCalledWith('CONN', 'A', undefined, 'B');
  });

  it('닫기: 남는 탭 수를 보내고, 닫은 탭 자리의 탭을 연다', async () => {
    const store = create();
    await store.getState().load();
    await store.getState().close('B');
    expect(deps.closeSqlTab).toHaveBeenCalledWith('CONN', 'B', 'delTab', 2);
    expect(store.getState().activeId).toBe('C');
    expect(closed).toEqual([['B']]);

    await store.getState().closeOthers('C');
    expect(deps.closeSqlTab).toHaveBeenLastCalledWith('CONN', 'C', 'delTab-other', 1);
    expect(store.getState().tabs.map((tab) => tab.sqlId)).toEqual(['C']);

    await store.getState().closeAll();
    expect(deps.closeSqlTab).toHaveBeenLastCalledWith('CONN', 'C', 'delTab-all', 0);
    expect(store.getState().activeId).toBeNull();
  });

  it('파일 삭제는 열린 탭이면 탭도 닫는다', async () => {
    const store = create();
    await store.getState().load();
    await store.getState().deleteFile('A');
    expect(deps.deleteSqlFile).toHaveBeenCalledWith('CONN', 'A', 2);
    expect(store.getState().tabs.map((tab) => tab.sqlId)).toEqual(['B', 'C']);
    await store.getState().deleteFile('Z');
    expect(deps.deleteSqlFile).toHaveBeenLastCalledWith('CONN', 'Z', 2);
  });

  it('탭 구조 요청은 순서대로 보낸다', async () => {
    const order: string[] = [];
    let release: () => void = () => undefined;
    deps.addSqlTab.mockImplementation(() => new Promise<void>((resolve) => {
      release = () => {
        order.push('add');
        resolve();
      };
    }));
    deps.closeSqlTab.mockImplementation(async () => {
      order.push('close');
    });
    const store = create();
    await store.getState().load();
    const creating = store.getState().createFile('x');
    await vi.waitFor(() => expect(deps.addSqlTab).toHaveBeenCalled());
    const closing = store.getState().close('A');
    await Promise.resolve();
    expect(order).toEqual([]);
    release();
    await Promise.all([creating, closing]);
    expect(order).toEqual(['add', 'close']);
  });
});
