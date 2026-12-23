import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// 그리드 / 편집기는 넘기는 값만 본다
vi.mock('@daracl/grid-react', () => ({
  DaraGrid: ({ items }: { items: { name: string }[] }) => <div data-testid="column-grid">{items.map((item) => item.name).join(',')}</div>,
}));
// 자동완성(sqlCompletion)이 불러오는 Monaco 는 실제로 띄우지 않는다(happy-dom 에서 클립보드 처리가 미처리 오류를 낸다)
vi.mock('@/common/components/SqlEditor/monaco', () => ({ monaco: {} }));
vi.mock('@/common/components/SqlEditor/LazyCodeViewer', () => ({
  LazyCodeViewer: ({ value }: { value: string }) => <pre data-testid="ddl-viewer">{value}</pre>,
}));

const state = vi.hoisted(() => ({
  conuid: 'C1',
  selectedObject: { objectType: 'table', name: 'PRODUCT' } as { objectType: string; name: string } | null,
  schema: 'PUBLIC',
  info: null,
  editorInsert: null,
}));
vi.mock('@/pages/database/workspace/store', () => ({
  useWorkspace: (selector: (value: typeof state) => unknown) => selector(state),
  defaultSchemaOf: () => 'PUBLIC',
  qualifiedName: (name: string) => name,
}));
const fetchObjectColumns = vi.hoisted(() => vi.fn());
vi.mock('@/pages/database/workspace/apis', () => ({ fetchObjectColumns, fetchObjects: vi.fn() }));
const fetchObjectDdl = vi.hoisted(() => vi.fn());
vi.mock('@/pages/database/workspace/apis/tools', () => ({ fetchObjectDdl, fetchPreference: vi.fn().mockResolvedValue('') }));

const { MetadataPanel } = await import('@/pages/database/workspace/panels/MetadataPanel');
const { invalidateObjectMeta, loadObjectColumns } = await import('@/pages/database/workspace/objectMetaCache');
const panel = { height: 300 } as never;

describe('메타 정보 탭(Column / DDL)', () => {
  beforeEach(() => {
    state.selectedObject = { objectType: 'table', name: 'PRODUCT' };
    // 읽어 둔 메타 정보는 테스트마다 비운다
    invalidateObjectMeta('C1');
    fetchObjectColumns.mockReset().mockResolvedValue([{ name: 'PRODUCT_ID' }, { name: 'PRICE' }]);
    fetchObjectDdl.mockReset().mockImplementation(async (_conuid: string, _type: string, name: string) => `CREATE TABLE ${name}`);
  });

  it('처음은 Column 탭이고 DDL 은 탭을 누를 때 읽는다', async () => {
    render(<MetadataPanel panel={panel} />);
    expect((await screen.findByTestId('column-grid')).textContent).toBe('PRODUCT_ID,PRICE');
    expect(screen.getByRole('tab', { name: 'Column' }).getAttribute('aria-selected')).toBe('true');
    expect(fetchObjectDdl).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('tab', { name: 'DDL' }));
    expect((await screen.findByTestId('ddl-viewer')).textContent).toBe('CREATE TABLE PRODUCT');
    expect(fetchObjectDdl).toHaveBeenCalledWith('C1', 'table', 'PRODUCT', 'PUBLIC');
    expect(screen.queryByTestId('column-grid')).toBeNull();

    await userEvent.click(screen.getByRole('tab', { name: 'Column' }));
    expect(screen.getByTestId('column-grid')).toBeTruthy();
  });

  it('DDL 탭에서 객체를 바꾸면 그 객체의 DDL 을 다시 읽는다', async () => {
    const view = render(<MetadataPanel panel={panel} />);
    await userEvent.click(await screen.findByRole('tab', { name: 'DDL' }));
    await screen.findByText('CREATE TABLE PRODUCT');

    state.selectedObject = { objectType: 'table', name: 'STOCK' };
    view.rerender(<MetadataPanel panel={panel} />);
    await waitFor(() => expect(screen.getByTestId('ddl-viewer').textContent).toBe('CREATE TABLE STOCK'));
  });

  it('DDL 을 읽지 못하면 오류를 보이고, 객체가 없으면 탭이 없다', async () => {
    fetchObjectDdl.mockRejectedValue(new Error('DDL 오류'));
    const view = render(<MetadataPanel panel={panel} />);
    await userEvent.click(await screen.findByRole('tab', { name: 'DDL' }));
    expect((await screen.findByRole('alert')).textContent).toBe('DDL 오류');

    state.selectedObject = null;
    view.rerender(<MetadataPanel panel={panel} />);
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('본 적이 있는 객체는 다시 눌러도 서버에서 읽지 않는다', async () => {
    const view = render(<MetadataPanel panel={panel} />);
    await userEvent.click(await screen.findByRole('tab', { name: 'DDL' }));
    await screen.findByText('CREATE TABLE PRODUCT');

    state.selectedObject = { objectType: 'table', name: 'STOCK' };
    view.rerender(<MetadataPanel panel={panel} />);
    await screen.findByText('CREATE TABLE STOCK');

    state.selectedObject = { objectType: 'table', name: 'PRODUCT' };
    view.rerender(<MetadataPanel panel={panel} />);
    await screen.findByText('CREATE TABLE PRODUCT');

    // PRODUCT, STOCK 한 번씩만 읽었다
    expect(fetchObjectColumns).toHaveBeenCalledTimes(2);
    expect(fetchObjectDdl).toHaveBeenCalledTimes(2);
    // 다른 화면(SQL 만들기 등)도 읽어 둔 컬럼을 쓴다
    expect(await loadObjectColumns('C1', 'table', 'PRODUCT', 'PUBLIC')).toEqual([{ name: 'PRODUCT_ID' }, { name: 'PRICE' }]);
    expect(fetchObjectColumns).toHaveBeenCalledTimes(2);
  });

  it('새로고침하면 보고 있는 객체의 메타 정보를 다시 읽는다', async () => {
    render(<MetadataPanel panel={panel} />);
    expect((await screen.findByTestId('column-grid')).textContent).toBe('PRODUCT_ID,PRICE');
    expect(fetchObjectColumns).toHaveBeenCalledTimes(1);

    fetchObjectColumns.mockResolvedValue([{ name: 'PRODUCT_ID' }, { name: 'PRICE' }, { name: 'NEW_COL' }]);
    await userEvent.click(screen.getByRole('button', { name: '메타 정보 새로고침' }));
    await waitFor(() => expect(screen.getByTestId('column-grid').textContent).toBe('PRODUCT_ID,PRICE,NEW_COL'));
    expect(fetchObjectColumns).toHaveBeenCalledTimes(2);

    // 객체 목록의 새로고침(접속 전체)도 다시 읽게 한다
    fetchObjectColumns.mockResolvedValue([{ name: 'ONLY' }]);
    invalidateObjectMeta('C1');
    await waitFor(() => expect(screen.getByTestId('column-grid').textContent).toBe('ONLY'));
    expect(fetchObjectColumns).toHaveBeenCalledTimes(3);
  });

  it('읽지 못한 요청은 남기지 않고, 다른 접속의 캐시는 지우지 않는다', async () => {
    fetchObjectColumns.mockRejectedValueOnce(new Error('조회 오류'));
    await expect(loadObjectColumns('C1', 'table', 'T1')).rejects.toThrow('조회 오류');
    expect(await loadObjectColumns('C1', 'table', 'T1')).toEqual([{ name: 'PRODUCT_ID' }, { name: 'PRICE' }]);
    expect(fetchObjectColumns).toHaveBeenCalledTimes(2);

    await loadObjectColumns('C2', 'table', 'T1');
    expect(fetchObjectColumns).toHaveBeenCalledTimes(3);
    invalidateObjectMeta('C1');
    await loadObjectColumns('C2', 'table', 'T1');
    expect(fetchObjectColumns).toHaveBeenCalledTimes(3);
    await loadObjectColumns('C1', 'table', 'T1');
    expect(fetchObjectColumns).toHaveBeenCalledTimes(4);
    invalidateObjectMeta('C2');
  });
});
