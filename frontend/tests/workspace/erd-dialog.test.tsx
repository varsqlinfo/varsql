import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';

// 그림은 라이브러리(@daracl/diagram) 테스트가 맡는다. 여기서는 넘기는 값만 본다
interface Table { name: string; colList?: unknown[] }
const erd = vi.hoisted(() => {
  const state = { tables: [] as { name: string; colList?: unknown[] }[], listeners: {} as Record<string, (() => void)[]> };
  const toJSON = () => ({ version: 1, viewMode: 'physical', tables: state.tables, relations: [], positions: { P: { x: 1, y: 2 } }, collapsed: [] });
  return {
    state,
    setTables: vi.fn((tables: { name: string }[]) => {
      state.tables = tables;
    }),
    loadJSON: vi.fn((json: { tables: { name: string }[] }) => {
      state.tables = json.tables;
    }),
    toJSON: vi.fn(toJSON),
    getTables: vi.fn(() => state.tables),
    getRelations: vi.fn(() => [{ name: 'FK_STOCK_PRODUCT' }]),
    on: vi.fn((type: string, listener: () => void) => {
      (state.listeners[type] ??= []).push(listener);
    }),
    emit: (type: string) => (state.listeners[type] ?? []).forEach((listener) => listener()),
    setEditable: vi.fn(),
    setResizable: vi.fn(),
    clearHistory: vi.fn(),
    focusTable: vi.fn(),
    setAllCollapsed: vi.fn(),
    getCollapsed: vi.fn(() => [] as string[]),
    setTheme: vi.fn(),
    destroy: vi.fn(),
    download: vi.fn(() => Promise.resolve()),
    options: null as unknown,
  };
});
vi.mock('@daracl/diagram', () => ({
  ErdDiagram: class {
    constructor(_el: HTMLElement, options: unknown) {
      erd.options = options;
      erd.state.listeners = {};
      return erd;
    }
  },
}));
vi.mock('@daracl/diagram/style.css', () => ({}));
const confirmDialog = vi.hoisted(() => vi.fn());
const choiceDialog = vi.hoisted(() => vi.fn());
vi.mock('@/common/components/ConfirmDialog', () => ({ confirmDialog, choiceDialog }));

const TABLES: Record<string, Table[]> = {
  PUBLIC: [{ name: 'PRODUCT', colList: [{ name: 'PRODUCT_ID', constraints: 'PK' }] }, { name: 'STOCK', colList: [{ name: 'PRODUCT_ID' }] }],
  OTHER: [{ name: 'MEMO', colList: [] }],
};
const FK = [{ fkName: 'FK_STOCK_PRODUCT', fkTable: 'STOCK', fkColumn: 'PRODUCT_ID', pkTable: 'PRODUCT', pkColumn: 'PRODUCT_ID', keySeq: 1 }];
const erdJson = (tables: Table[]) => ({ version: 1, viewMode: 'physical', tables, relations: [], positions: {}, collapsed: [] });
const SAVED_PUBLIC = erdJson([{ name: 'PRODUCT', colList: [{ name: 'PRODUCT_ID', constraints: 'PK' }] }]);
const SAVED = { erdVal: JSON.stringify({ format: 1, schemas: { PUBLIC: SAVED_PUBLIC } }), version: 3, updName: '홍길동(hong)', updDt: '2026-12-22 10:00:00' };

const api = vi.hoisted(() => ({
  fetchTablesWithColumns: vi.fn(),
  fetchErdRelations: vi.fn(),
  fetchSavedErd: vi.fn(),
  saveErd: vi.fn(),
  fetchErdHistories: vi.fn(),
  fetchErdHistory: vi.fn(),
}));
vi.mock('@/pages/database/workspace/apis/tools', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchErdInfo: vi.fn().mockResolvedValue({ currentSchemaName: 'PUBLIC', schemaList: ['PUBLIC', 'OTHER'] }),
  ...api,
}));

const { ErdDialog, ErdView, erdWindowUrl } = await import('@/pages/database/workspace/tools/ErdDialog');

describe('ERD 보기', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    erd.state.tables = [];
    confirmDialog.mockResolvedValue(true);
    choiceDialog.mockResolvedValue('confirm');
    api.fetchTablesWithColumns.mockImplementation(async (_conuid: string, schema: string) => TABLES[schema]);
    api.fetchErdRelations.mockImplementation(async (_conuid: string, schema: string) => (schema === 'PUBLIC' ? FK : []));
    api.fetchSavedErd.mockResolvedValue(null);
    api.saveErd.mockResolvedValue(1);
    api.fetchErdHistories.mockResolvedValue({ list: [], pagination: null });
  });

  it('저장한 ERD 가 없으면 현재 스키마의 테이블과 FK 를 그리고, 스키마를 바꾸면 다시 그린다', async () => {
    render(<ErdDialog conuid="C1" open onClose={() => undefined} />);
    await waitFor(() => expect(erd.setTables).toHaveBeenCalledWith(TABLES.PUBLIC, FK, { inferRelations: false }));
    expect(api.fetchTablesWithColumns).toHaveBeenCalledWith('C1', 'PUBLIC');
    expect((await screen.findByRole('status')).textContent).toContain('테이블 2 개, 관계 1 개 · DB 에서 읽은 내용');
    // 버튼 글자는 화면 언어로 넘긴다
    expect(erd.options).toMatchObject({ theme: 'light', messages: { zoomIn: '확대', zoomOut: '축소', addTable: '테이블 추가' } });

    await userEvent.selectOptions(screen.getByRole('combobox', { name: '스키마' }), 'OTHER');
    await waitFor(() => expect(erd.setTables).toHaveBeenLastCalledWith(TABLES.OTHER, [], { inferRelations: false }));
  });

  it('이름으로 관계 추정, 모두 접기 / 펴기', async () => {
    const view = render(<ErdDialog conuid="C1" open onClose={() => undefined} />);
    await waitFor(() => expect(erd.setTables).toHaveBeenCalled());

    // 추정을 켜면 위치는 그대로 두고 다시 그린다
    await userEvent.click(screen.getByRole('checkbox', { name: '이름으로 관계 추정' }));
    await waitFor(() => expect(erd.setTables).toHaveBeenLastCalledWith(TABLES.PUBLIC, FK, { inferRelations: true, positions: { P: { x: 1, y: 2 } }, collapsed: [] }));

    // 테이블 찾기는 다이어그램의 찾기(도구 모음)를 쓴다: 화면에는 따로 두지 않는다
    expect(screen.queryByRole('combobox', { name: '테이블 찾기' })).toBeNull();
    expect(erd.options).toMatchObject({ searchable: true, messages: { search: '테이블 / 컬럼 찾기', searchPrevious: '이전', searchNext: '다음' } });

    // 버튼 하나로 접기 ↔ 펴기를 오간다
    await userEvent.click(screen.getByRole('button', { name: '모두 접기' }));
    expect(erd.setAllCollapsed).toHaveBeenLastCalledWith(true);
    expect(screen.queryByRole('button', { name: '모두 접기' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '모두 펴기' }));
    expect(erd.setAllCollapsed).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('button', { name: '모두 접기' })).toBeTruthy();

    // 닫으면 정리한다
    view.unmount();
    expect(erd.destroy).toHaveBeenCalled();
  });

  it('이미지 다운로드(PNG / SVG)와 새창보기', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<ErdDialog conuid="C1" open onClose={() => undefined} />);
    await waitFor(() => expect(erd.setTables).toHaveBeenCalled());

    const png = await screen.findByRole('button', { name: '이미지 다운로드' });
    await waitFor(() => expect(png).toHaveProperty('disabled', false));
    await userEvent.click(png);
    expect(erd.download).toHaveBeenLastCalledWith('erd-PUBLIC.png');
    await userEvent.click(screen.getByRole('button', { name: 'SVG' }));
    expect(erd.download).toHaveBeenLastCalledWith('erd-PUBLIC.svg');

    // 지금 보는 스키마로 새 창을 연다
    await userEvent.selectOptions(screen.getByRole('combobox', { name: '스키마' }), 'OTHER');
    await userEvent.click(screen.getByRole('button', { name: '새창보기' }));
    // 새 창은 @daracl/core 의 popup 으로 연다(주소는 절대 주소로 바뀐다)
    expect(new URL(String(open.mock.calls[0][0])).href).toBe(new URL(erdWindowUrl('C1', 'OTHER'), document.baseURI).href);
    expect(erdWindowUrl('C1', 'OTHER')).toContain('/database/erd?conuid=C1&schema=OTHER');
    open.mockRestore();
  });

  it('새 창 화면: 주소의 스키마로 열고 새창보기 버튼은 없다', async () => {
    render(<ErdView conuid="C1" initialSchema="OTHER" newWindow={false} />);
    await waitFor(() => expect(erd.setTables).toHaveBeenLastCalledWith(TABLES.OTHER, [], { inferRelations: false }));
    expect(api.fetchTablesWithColumns).not.toHaveBeenCalledWith('C1', 'PUBLIC');
    expect(screen.queryByRole('button', { name: '새창보기' })).toBeNull();
  });
});

describe('ERD 수정 · 저장', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    erd.state.tables = [];
    confirmDialog.mockResolvedValue(true);
    choiceDialog.mockResolvedValue('confirm');
    api.fetchTablesWithColumns.mockImplementation(async (_conuid: string, schema: string) => TABLES[schema]);
    api.fetchErdRelations.mockResolvedValue([]);
    api.fetchSavedErd.mockResolvedValue(SAVED);
    api.saveErd.mockResolvedValue(4);
    api.fetchErdHistories.mockResolvedValue({ list: [], pagination: null });
  });

  it('저장한 ERD 가 있으면 DB 를 읽지 않고 그것을 그린다. 저장하지 않은 스키마는 DB 에서 읽는다', async () => {
    render(<ErdView conuid="C1" />);
    await waitFor(() => expect(erd.loadJSON).toHaveBeenCalledWith(SAVED_PUBLIC));
    expect(api.fetchTablesWithColumns).not.toHaveBeenCalled();
    expect((await screen.findByRole('status')).textContent).toContain('저장 버전 3 · 홍길동(hong) · 2026-12-22 10:00:00');
    // 저장한 ERD 를 보는 중에는 관계 추정을 쓰지 않고, 고친 것이 없으면 저장할 것도 없다
    expect(screen.getByRole('checkbox', { name: '이름으로 관계 추정' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: '저장' })).toHaveProperty('disabled', true);

    await userEvent.selectOptions(screen.getByRole('combobox', { name: '스키마' }), 'OTHER');
    await waitFor(() => expect(erd.setTables).toHaveBeenLastCalledWith(TABLES.OTHER, [], { inferRelations: false }));
  });

  it('수정 모드를 켜고 고치면 "수정됨"이 뜨고, 저장하면 지금 스키마만 바꿔 읽어 온 버전으로 보낸다', async () => {
    render(<ErdView conuid="C1" />);
    await waitFor(() => expect(erd.loadJSON).toHaveBeenCalled());

    await userEvent.click(screen.getByRole('checkbox', { name: '수정 모드' }));
    expect(erd.setEditable).toHaveBeenLastCalledWith(true);
    expect(erd.setResizable).toHaveBeenLastCalledWith(true);

    // 라이브러리가 수정(change)을 알리면
    erd.state.tables = [...SAVED_PUBLIC.tables, { name: 'NEW_TABLE', colList: [] }];
    erd.emit('change');
    expect(await screen.findByText('수정됨(저장 안 함)')).toBeTruthy();

    api.fetchSavedErd.mockResolvedValue({ ...SAVED, version: 4 });
    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(api.saveErd).toHaveBeenCalledTimes(1));
    const [conuid, erdVal, version] = api.saveErd.mock.calls[0] as [string, string, number];
    expect([conuid, version]).toEqual(['C1', 3]);
    expect(JSON.parse(erdVal).schemas.PUBLIC.tables.map((table: Table) => table.name)).toEqual(['PRODUCT', 'NEW_TABLE']);
    await waitFor(() => expect(screen.queryByText('수정됨(저장 안 함)')).toBeNull());
    expect(screen.getByRole('status').textContent).toContain('저장 버전 4');
  });

  it('그 사이 다른 사용자가 저장했으면(409) 물어보고, 최신 값의 다른 스키마를 지키며 다시 저장한다', async () => {
    render(<ErdView conuid="C1" />);
    await waitFor(() => expect(erd.loadJSON).toHaveBeenCalled());
    erd.emit('change');
    await screen.findByText('수정됨(저장 안 함)');

    api.saveErd.mockRejectedValueOnce(new ApiError('changed', { resultCode: 409 } as never, null)).mockResolvedValueOnce(6);
    api.fetchSavedErd.mockResolvedValue({ ...SAVED, version: 5, erdVal: JSON.stringify({ format: 1, schemas: { PUBLIC: erdJson([]), OTHER: erdJson([{ name: 'MEMO' }]) } }) });
    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(api.saveErd).toHaveBeenCalledTimes(2));
    expect(confirmDialog).toHaveBeenCalledWith(expect.objectContaining({ title: '다른 사용자가 먼저 저장했습니다' }));
    const [, erdVal, version] = api.saveErd.mock.calls[1] as [string, string, number];
    expect(version).toBe(5);
    const doc = JSON.parse(erdVal);
    expect(doc.schemas.OTHER.tables).toEqual([{ name: 'MEMO' }]);
    expect(doc.schemas.PUBLIC.tables).toEqual(SAVED_PUBLIC.tables);
  });

  it('DB 에서 다시 불러오기: 확인한 뒤 위치를 지키며 DB 내용으로 바꾸고 수정된 것으로 본다', async () => {
    render(<ErdView conuid="C1" />);
    await waitFor(() => expect(erd.loadJSON).toHaveBeenCalled());

    await userEvent.click(screen.getByRole('button', { name: 'DB 에서 다시 불러오기' }));
    await waitFor(() => expect(erd.setTables).toHaveBeenLastCalledWith(TABLES.PUBLIC, [], { inferRelations: false, positions: { P: { x: 1, y: 2 } }, collapsed: [] }));
    expect(choiceDialog).toHaveBeenCalledWith(expect.objectContaining({ secondaryLabel: '없는 테이블만 넣기' }));
    expect(await screen.findByText('수정됨(저장 안 함)')).toBeTruthy();
    expect(screen.getByRole('button', { name: '저장' })).toHaveProperty('disabled', false);
  });

  it('DB 에서 다시 불러오기 > 없는 테이블만 넣기: 지금 ERD 는 두고 없는 테이블과 그 FK 만 더한다', async () => {
    api.fetchErdRelations.mockResolvedValue(FK);
    render(<ErdView conuid="C1" />);
    await waitFor(() => expect(erd.loadJSON).toHaveBeenCalledWith(SAVED_PUBLIC));

    choiceDialog.mockResolvedValueOnce('secondary');
    await userEvent.click(screen.getByRole('button', { name: 'DB 에서 다시 불러오기' }));
    await waitFor(() => expect(erd.setTables).toHaveBeenCalledTimes(1));
    const [tables, relations, options] = erd.setTables.mock.calls[0] as unknown as [Table[], unknown[], { positions: Record<string, unknown>; inferRelations: boolean }];
    // 저장해 둔 PRODUCT 는 그대로, 없는 STOCK 만 뒤에 붙는다
    expect(tables[0]).toEqual(SAVED_PUBLIC.tables[0]);
    expect(tables.map((table) => table.name)).toEqual(['PRODUCT', 'STOCK']);
    expect(relations).toEqual(FK);
    expect(options.inferRelations).toBe(false);
    expect(Object.keys(options.positions)).toEqual(['P', 'STOCK']);
    expect(erd.focusTable).toHaveBeenCalledWith('STOCK');
    expect(await screen.findByText('수정됨(저장 안 함)')).toBeTruthy();
    // 저장한 ERD 를 보던 상태는 유지된다
    expect(screen.getByRole('status').textContent).toContain('저장 버전 3');

    // 더할 것이 없으면 그대로 둔다
    erd.state.tables = TABLES.PUBLIC;
    choiceDialog.mockResolvedValueOnce('secondary');
    await userEvent.click(screen.getByRole('button', { name: 'DB 에서 다시 불러오기' }));
    await waitFor(() => expect(api.fetchTablesWithColumns).toHaveBeenCalledTimes(2));
    expect(erd.setTables).toHaveBeenCalledTimes(1);
  });

  it('저장하지 않고 스키마를 바꾸려 하면 묻고, 취소하면 그대로 둔다', async () => {
    render(<ErdView conuid="C1" />);
    await waitFor(() => expect(erd.loadJSON).toHaveBeenCalled());
    erd.emit('change');
    await screen.findByText('수정됨(저장 안 함)');

    confirmDialog.mockResolvedValueOnce(false);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: '스키마' }), 'OTHER');
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledWith(expect.objectContaining({ title: '저장하지 않은 수정' })));
    expect((screen.getByRole('combobox', { name: '스키마' }) as HTMLSelectElement).value).toBe('PUBLIC');
    expect(api.fetchTablesWithColumns).not.toHaveBeenCalled();
  });

  it('이력 비교: 버전을 고르면 지금 화면과의 차이를 보여 주고, 그 버전을 화면에 불러온다', async () => {
    const old = erdJson([{ name: 'PRODUCT', colList: [{ name: 'PRODUCT_ID', constraints: 'PK' }] }, { name: 'OLD_TABLE', colList: [] }]);
    api.fetchErdHistories.mockResolvedValue({ list: [{ histSeq: 11, version: 2, updName: '김철수(kim)', updDt: '2026-12-21 09:00:00' }, { histSeq: 10, version: 1, updName: '홍길동(hong)', updDt: '2026-12-20 09:00:00' }], pagination: { page: 1, pageSize: 30, totalCount: 2, totalPages: 1 } });
    api.fetchErdHistory.mockImplementation(async (_conuid: string, histSeq: number) => ({ histSeq, version: histSeq - 9, erdVal: JSON.stringify({ format: 1, schemas: histSeq === 11 ? { PUBLIC: old } : {} }) }));

    render(<ErdView conuid="C1" />);
    await waitFor(() => expect(erd.loadJSON).toHaveBeenCalledWith(SAVED_PUBLIC));
    await userEvent.click(screen.getByRole('button', { name: '이력 비교' }));

    // 최근 버전이 골라져 있고, 그 버전 → 지금 화면의 차이가 나온다
    const list = await screen.findByRole('listbox', { name: '저장 이력' });
    expect(within(list).getAllByRole('option').map((item) => item.textContent)).toEqual(['v22026-12-21 09:00:00 · 김철수(kim)', 'v12026-12-20 09:00:00 · 홍길동(hong)']);
    const diff = await screen.findByTestId('erd-diff');
    expect(diff.textContent).toContain('삭제된 테이블 (1)');
    expect(diff.textContent).toContain('OLD_TABLE');
    expect(screen.getByText('v2 → 지금 화면')).toBeTruthy();

    // 그 버전에 이 스키마가 없으면 알려 준다
    await userEvent.click(within(list).getAllByRole('option')[1].querySelector('button')!);
    expect(await screen.findByText('이 버전에는 스키마 PUBLIC 의 ERD 가 없습니다.')).toBeTruthy();

    // 버전 2 를 화면에 불러오면 저장 전까지 "수정됨"
    await userEvent.click(within(list).getAllByRole('option')[0].querySelector('button')!);
    await screen.findByText('v2 → 지금 화면');
    await waitFor(() => expect(screen.getByRole('button', { name: '이 버전을 화면에 불러오기' })).toHaveProperty('disabled', false));
    await userEvent.click(screen.getByRole('button', { name: '이 버전을 화면에 불러오기' }));
    expect(erd.loadJSON).toHaveBeenLastCalledWith(old);
    expect(await screen.findByText('수정됨(저장 안 함)')).toBeTruthy();
    expect(screen.queryByRole('listbox', { name: '저장 이력' })).toBeNull();
  });
});
