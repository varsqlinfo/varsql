import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// 그림은 라이브러리(@daracl/diagram) 테스트가 맡는다. 여기서는 넘기는 값만 본다
const erd = vi.hoisted(() => ({
  setTables: vi.fn(),
  getRelations: vi.fn(() => [{ name: 'FK_STOCK_PRODUCT' }]),
  focusTable: vi.fn(),
  setAllCollapsed: vi.fn(),
  setTheme: vi.fn(),
  destroy: vi.fn(),
  download: vi.fn(() => Promise.resolve()),
  options: null as unknown,
}));
vi.mock('@daracl/diagram', () => ({
  ErdDiagram: class {
    constructor(_el: HTMLElement, options: unknown) {
      erd.options = options;
      return erd;
    }
  },
}));
vi.mock('@daracl/diagram/style.css', () => ({}));

const TABLES = {
  PUBLIC: [{ name: 'PRODUCT', colList: [{ name: 'PRODUCT_ID', constraints: 'PK' }] }, { name: 'STOCK', colList: [{ name: 'PRODUCT_ID' }] }],
  OTHER: [{ name: 'MEMO', colList: [] }],
};
const FK = [{ fkName: 'FK_STOCK_PRODUCT', fkTable: 'STOCK', fkColumn: 'PRODUCT_ID', pkTable: 'PRODUCT', pkColumn: 'PRODUCT_ID', keySeq: 1 }];
const fetchTablesWithColumns = vi.hoisted(() => vi.fn());
const fetchErdRelations = vi.hoisted(() => vi.fn());
vi.mock('@/pages/database/workspace/apis/tools', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchErdInfo: vi.fn().mockResolvedValue({ currentSchemaName: 'PUBLIC', schemaList: ['PUBLIC', 'OTHER'] }),
  fetchTablesWithColumns,
  fetchErdRelations,
}));

const { ErdDialog, ErdView, erdWindowUrl } = await import('@/pages/database/workspace/tools/ErdDialog');

describe('ERD 보기', () => {
  beforeEach(() => {
    [erd.setTables, erd.getRelations, erd.focusTable, erd.setAllCollapsed, erd.setTheme, erd.destroy, erd.download].forEach((mock) => mock.mockClear());
    fetchTablesWithColumns.mockImplementation(async (_conuid: string, schema: 'PUBLIC' | 'OTHER') => TABLES[schema]);
    fetchErdRelations.mockImplementation(async (_conuid: string, schema: string) => (schema === 'PUBLIC' ? FK : []));
  });

  it('현재 스키마의 테이블과 FK 를 그리고, 스키마를 바꾸면 다시 그린다', async () => {
    render(<ErdDialog conuid="C1" open onClose={() => undefined} />);
    await waitFor(() => expect(erd.setTables).toHaveBeenCalledWith(TABLES.PUBLIC, FK, { inferRelations: false }));
    expect(fetchTablesWithColumns).toHaveBeenCalledWith('C1', 'PUBLIC');
    expect(await screen.findByText('테이블 2 개, 관계 1 개')).toBeTruthy();
    // 버튼 글자는 화면 언어로 넘긴다
    expect(erd.options).toMatchObject({ theme: 'light', messages: { zoomIn: '확대', zoomOut: '축소' } });

    await userEvent.selectOptions(screen.getByRole('combobox', { name: '스키마' }), 'OTHER');
    await waitFor(() => expect(erd.setTables).toHaveBeenLastCalledWith(TABLES.OTHER, [], { inferRelations: false }));
  });

  it('이름으로 관계 추정, 테이블 찾기, 모두 접기 / 펴기', async () => {
    const view = render(<ErdDialog conuid="C1" open onClose={() => undefined} />);
    await waitFor(() => expect(erd.setTables).toHaveBeenCalled());

    await userEvent.click(screen.getByRole('checkbox', { name: '이름으로 관계 추정' }));
    await waitFor(() => expect(erd.setTables).toHaveBeenLastCalledWith(TABLES.PUBLIC, FK, { inferRelations: true }));

    // 일부만 써도 찾는다(대소문자 무시)
    const input = screen.getByRole('combobox', { name: '테이블 찾기' });
    await userEvent.type(input, 'sto');
    fireEvent.submit(input.closest('form')!);
    expect(erd.focusTable).toHaveBeenCalledWith('STOCK');

    await userEvent.click(screen.getByRole('button', { name: '모두 접기' }));
    expect(erd.setAllCollapsed).toHaveBeenLastCalledWith(true);
    await userEvent.click(screen.getByRole('button', { name: '모두 펴기' }));
    expect(erd.setAllCollapsed).toHaveBeenLastCalledWith(false);

    // 닫으면 정리한다
    view.unmount();
    expect(erd.destroy).toHaveBeenCalled();
  });

  it('이미지 다운로드(PNG / SVG)와 새창보기', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<ErdDialog conuid="C1" open onClose={() => undefined} />);
    await waitFor(() => expect(erd.setTables).toHaveBeenCalled());

    await userEvent.click(await screen.findByRole('button', { name: '이미지 다운로드' }));
    expect(erd.download).toHaveBeenLastCalledWith('erd-PUBLIC.png');
    await userEvent.click(screen.getByRole('button', { name: 'SVG' }));
    expect(erd.download).toHaveBeenLastCalledWith('erd-PUBLIC.svg');

    // 지금 보는 스키마로 새 창을 연다
    await userEvent.selectOptions(screen.getByRole('combobox', { name: '스키마' }), 'OTHER');
    await userEvent.click(screen.getByRole('button', { name: '새창보기' }));
    expect(open).toHaveBeenCalledWith(erdWindowUrl('C1', 'OTHER'), '_blank', 'noopener');
    expect(erdWindowUrl('C1', 'OTHER')).toContain('/database/erd?conuid=C1&schema=OTHER');
    open.mockRestore();
  });

  it('새 창 화면: 주소의 스키마로 열고 새창보기 버튼은 없다', async () => {
    render(<ErdView conuid="C1" initialSchema="OTHER" newWindow={false} />);
    await waitFor(() => expect(erd.setTables).toHaveBeenLastCalledWith(TABLES.OTHER, [], { inferRelations: false }));
    expect(fetchTablesWithColumns).not.toHaveBeenCalledWith('C1', 'PUBLIC');
    expect(screen.queryByRole('button', { name: '새창보기' })).toBeNull();
  });
});
