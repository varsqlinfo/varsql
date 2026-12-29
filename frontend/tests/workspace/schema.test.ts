import { describe, expect, it, vi } from 'vitest';
import { createLayoutStorage } from '@/pages/database/workspace/layoutStorage';
import { createWorkspaceStore, initialSchema, isReadOnlyOf, qualifiedName } from '@/pages/database/workspace/store';

const base = { conuid: 'C1', vname: 'db', type: 'H2', limitSelectRow: 100, maxExportCount: 1000 };
const screenConfigInfo = { schema: 'PUBLIC', schemaList: ['INFORMATION_SCHEMA', 'PUBLIC', 'SALES'] };

describe('객체 패널 스키마 선택', () => {
  it('처음 스키마: 저장한 selectSchema 가 목록에 있으면 그것, 아니면 접속 기본 스키마', () => {
    expect(initialSchema({ screenConfigInfo })).toBe('PUBLIC');
    expect(initialSchema({ screenConfigInfo, screenSetting: { 'main.database.setting': { selectSchema: 'SALES' } } })).toBe('SALES');
    // JSON 문자열로 저장된 기존 값도 읽는다
    expect(initialSchema({ screenConfigInfo, screenSetting: { 'main.database.setting': '{"selectSchema":"SALES"}' } })).toBe('SALES');
    // 없어진 스키마는 기본으로
    expect(initialSchema({ screenConfigInfo, screenSetting: { 'main.database.setting': { selectSchema: 'GONE' } } })).toBe('PUBLIC');
  });

  it('SQL 이름: 기본 스키마가 아니면 스키마.이름(기존 getTableName)', () => {
    expect(qualifiedName('T1', 'PUBLIC', 'PUBLIC')).toBe('T1');
    expect(qualifiedName('T1', 'SALES', 'PUBLIC')).toBe('SALES.T1');
    expect(qualifiedName('T1', '', 'PUBLIC')).toBe('T1');
  });

  it('스키마를 바꾸면 고른 객체를 비우고, SQL 실행에 스키마를 넘긴다', async () => {
    const executeSql = vi.fn().mockResolvedValue([]);
    const store = createWorkspaceStore({ ...base, screenConfigInfo }, { executeSql, cancelSql: vi.fn() });
    store.getState().selectObject({ objectType: 'table', name: 'T1' });
    store.getState().setSchema('SALES');
    expect(store.getState().schema).toBe('SALES');
    expect(store.getState().selectedObject).toBeNull();
    await store.getState().runSql('select 1');
    expect(executeSql.mock.calls[0][1]).toMatchObject({ schema: 'SALES' });
  });

  it('선택 스키마는 레이아웃 설정과 함께 저장되고 서로 덮어쓰지 않는다', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const storage = createLayoutStorage('C1', { other: 1 }, save);
    await storage.update({ selectSchema: 'SALES' });
    await storage.clear?.();
    expect(JSON.parse(save.mock.calls[0][2] as string)).toEqual({ other: 1, selectSchema: 'SALES' });
    expect(JSON.parse(save.mock.calls[1][2] as string)).toEqual({ other: 1, selectSchema: 'SALES' });
  });
});

describe('DB 탭별 테마', () => {
  it('저장한 mainTheme 가 있으면 그것, 없으면 지금 화면 테마', async () => {
    const { initialTheme } = await import('@/pages/database/workspace/store');
    expect(initialTheme({ screenSetting: { 'main.database.setting': { mainTheme: 'dark' } } }, 'light')).toBe('dark');
    expect(initialTheme({ screenSetting: { 'main.database.setting': '{"mainTheme":"light"}' } }, 'dark')).toBe('light');
    expect(initialTheme({ screenSetting: {} }, 'dark')).toBe('dark');
    // 모르는 값은 쓰지 않는다
    expect(initialTheme({ screenSetting: { 'main.database.setting': { mainTheme: 'blue' } } }, 'light')).toBe('light');
  });

  it('DB 마다 따로 가진다', () => {
    const first = createWorkspaceStore({ ...base, screenConfigInfo, screenSetting: { 'main.database.setting': { mainTheme: 'dark' } } }, { executeSql: vi.fn(), cancelSql: vi.fn() });
    const second = createWorkspaceStore({ ...base, conuid: 'C2', screenConfigInfo, screenSetting: { 'main.database.setting': { mainTheme: 'light' } } }, { executeSql: vi.fn(), cancelSql: vi.fn() });
    expect(first.getState().theme).toBe('dark');
    expect(second.getState().theme).toBe('light');
    second.getState().setTheme('dark');
    first.getState().setTheme('light');
    expect([first.getState().theme, second.getState().theme]).toEqual(['light', 'dark']);
  });
});

describe('읽기 전용 접속', () => {
  it('screenConfigInfo.onlySelect 가 true 일 때만 읽기 전용이다(객체 메뉴의 데이터 수정을 내지 않는다)', () => {
    expect(isReadOnlyOf({ screenConfigInfo: { ...screenConfigInfo, onlySelect: true } })).toBe(true);
    expect(isReadOnlyOf({ screenConfigInfo: { ...screenConfigInfo, onlySelect: false } })).toBe(false);
    expect(isReadOnlyOf({ screenConfigInfo })).toBe(false);
    expect(isReadOnlyOf({ screenConfigInfo: null })).toBe(false);
    expect(isReadOnlyOf({})).toBe(false);
  });
});
