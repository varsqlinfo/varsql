import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// 그리드 / 편집기는 넘기는 값만 본다
vi.mock('@daracl/grid-react', () => ({
  DaraGrid: ({ items }: { items: { name: string }[] }) => <div data-testid="column-grid">{items.map((item) => item.name).join(',')}</div>,
}));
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
vi.mock('@/pages/database/workspace/apis', () => ({ fetchObjectColumns }));
const fetchObjectDdl = vi.hoisted(() => vi.fn());
vi.mock('@/pages/database/workspace/apis/tools', () => ({ fetchObjectDdl, fetchPreference: vi.fn().mockResolvedValue('') }));

const { MetadataPanel } = await import('@/pages/database/workspace/panels/MetadataPanel');
const panel = { height: 300 } as never;

describe('메타 정보 탭(Column / DDL)', () => {
  beforeEach(() => {
    state.selectedObject = { objectType: 'table', name: 'PRODUCT' };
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
});
