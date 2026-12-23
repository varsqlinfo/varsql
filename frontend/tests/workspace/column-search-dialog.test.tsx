import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface ToolbarItem {
  name: string;
  defaultValue?: unknown;
  renderer: string | { type: string; listItem?: { list: { label: string; value: string }[] }; exportOptions?: Record<string, { fileName?: string }> };
  change?: (info: { value: unknown }) => void;
  search?: () => unknown;
}
interface GridProps {
  items: { table: string; column: string }[];
  fields: { name: string }[];
  options: { search?: unknown; toolbar: { enabled: boolean; items: { position: string; children: ToolbarItem[] }[][] } };
}

// grid 는 넘기는 값(행, toolbar 설정)만 본다. toolbar 의 값은 toolbarValues 로 흉내 낸다
const grid = vi.hoisted(() => ({ props: null as unknown, toolbarValues: {} as Record<string, unknown> }));
vi.mock('@daracl/grid-react', async () => {
  const { forwardRef, useImperativeHandle } = await import('react');
  return {
    DaraGrid: forwardRef((props: GridProps, ref) => {
      grid.props = props;
      useImperativeHandle(ref, () => ({ grid: { getToolbarValues: () => grid.toolbarValues } }));
      return <div data-testid="hit-grid">{props.items.map((item) => `${item.table}.${item.column}`).join(',')}</div>;
    }),
  };
});

const tools = vi.hoisted(() => ({ fetchColumnSearchInfo: vi.fn(), fetchObjects: vi.fn() }));
vi.mock('@/pages/database/workspace/apis/tools', async (original) => ({ ...(await original<object>()), fetchColumnSearchInfo: tools.fetchColumnSearchInfo }));
// 테이블 정보는 객체 목록 캐시(objectMetaCache)로 읽는다
vi.mock('@/pages/database/workspace/apis', async (original) => ({ ...(await original<object>()), fetchObjects: tools.fetchObjects }));

const { ColumnSearchDialog } = await import('@/pages/database/workspace/tools/UtilDialogs');
const { invalidateObjectMeta } = await import('@/pages/database/workspace/objectMetaCache');

function toolbarItem(name: string): ToolbarItem {
  const props = grid.props as GridProps;
  const item = props.options.toolbar.items.flat().flatMap((layout) => layout.children).find((child) => child.name === name);
  if (!item) throw new Error(`toolbar 에 ${name} 이 없다`);
  return item;
}

describe('테이블 컬럼 찾기', () => {
  beforeEach(() => {
    grid.props = null;
    grid.toolbarValues = {};
    tools.fetchColumnSearchInfo.mockReset().mockResolvedValue({ schemaList: ['PUBLIC', 'SALES'], currentSchemaName: 'PUBLIC' });
    invalidateObjectMeta('C1');
    tools.fetchObjects.mockReset().mockImplementation(async (_conuid: string, _type: string, _refresh: boolean, schema: string) => (schema === 'SALES'
      ? [{ name: 'ORDERS', colList: [{ name: 'ORDER_ID' }] }]
      : [{ name: 'PRODUCT', colList: [{ name: 'PRODUCT_ID', comment: '상품 번호' }, { name: 'PRICE', typeAndLength: 'NUMBER(10)', comment: '가격' }] }, { name: 'STOCK', colList: [{ name: 'PRODUCT_ID' }] }]));
  });

  it('스키마 · 찾기 · 파일 받기를 grid toolbar 에 두고, grid 자체 검색은 쓰지 않는다', async () => {
    render(<ColumnSearchDialog conuid="C1" open onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('hit-grid').textContent).toBe('PRODUCT.PRODUCT_ID,PRODUCT.PRICE,STOCK.PRODUCT_ID'));

    const props = grid.props as GridProps;
    expect(props.options.search).toBeUndefined();
    expect(props.fields.map((field) => field.name)).toEqual(['table', 'column', 'typeAndLength', 'nullable', 'comment']);
    expect(props.options.toolbar.enabled).toBe(true);

    const schema = toolbarItem('schema');
    expect(schema.defaultValue).toBe('PUBLIC');
    expect((schema.renderer as { listItem: { list: { value: string }[] } }).listItem.list.map((item) => item.value)).toEqual(['PUBLIC', 'SALES']);
    expect(toolbarItem('searchValue').renderer).toBe('search');

    const file = toolbarItem('fileFormat').renderer as { type: string; listItem: { list: { value: string }[] }; exportOptions: Record<string, { fileName?: string }> };
    expect(file.type).toBe('exportFile');
    expect(file.listItem.list.map((item) => item.value)).toEqual(['csv', 'excel']);
    expect(file.exportOptions.csv.fileName).toBe('column-search.csv');
    expect(file.exportOptions.excel.fileName).toBe('column-search.xlsx');
    // 화면에 따로 둔 찾기 / CSV 버튼은 없다
    expect(screen.queryByRole('button', { name: '찾기' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'CSV' })).toBeNull();
  });

  it('toolbar 에서 찾으면 컬럼 이름 · 설명으로 거르고, 스키마를 바꾸면 그 스키마를 읽는다', async () => {
    render(<ColumnSearchDialog conuid="C1" open onClose={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId('hit-grid').textContent).toContain('STOCK.PRODUCT_ID'));

    grid.toolbarValues = { searchValue: 'PRICE' };
    act(() => {
      expect(toolbarItem('searchValue').search?.()).toBe(false);
    });
    expect(screen.getByTestId('hit-grid').textContent).toBe('PRODUCT.PRICE');

    grid.toolbarValues = { searchValue: '번호' };
    act(() => void toolbarItem('searchValue').search?.());
    expect(screen.getByTestId('hit-grid').textContent).toBe('PRODUCT.PRODUCT_ID');

    // 테이블 이름 · 타입 같은 다른 열에서도 찾는다
    grid.toolbarValues = { searchValue: 'STOCK' };
    act(() => void toolbarItem('searchValue').search?.());
    expect(screen.getByTestId('hit-grid').textContent).toBe('STOCK.PRODUCT_ID');
    grid.toolbarValues = { searchValue: 'number*' };
    act(() => void toolbarItem('searchValue').search?.());
    expect(screen.getByTestId('hit-grid').textContent).toBe('PRODUCT.PRICE');

    grid.toolbarValues = { searchValue: '' };
    act(() => void toolbarItem('searchValue').search?.());
    // dropdown 값은 배열로 온다
    act(() => toolbarItem('schema').change?.({ value: ['SALES'] }));
    await waitFor(() => expect(screen.getByTestId('hit-grid').textContent).toBe('ORDERS.ORDER_ID'));
    expect(tools.fetchObjects).toHaveBeenLastCalledWith('C1', 'table', false, 'SALES');
  });
});
