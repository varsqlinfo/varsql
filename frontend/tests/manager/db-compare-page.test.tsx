import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchDatabaseOptions: vi.fn(),
  fetchObjectTypes: vi.fn(),
  fetchObjectMetadata: vi.fn(),
}));

vi.mock('@/pages/manager/apis', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }));
// Monaco 비교 화면 대신 넘긴 값만 보여 준다
vi.mock('@/common/components/SqlEditor/LazyCodeViewer', () => ({
  LazyDiffViewer: ({ original, modified }: { original: string; modified: string }) => <pre data-testid="diff">{`${original}|${modified}`}</pre>,
}));

const { default: DbComparePage } = await import('@/pages/manager/pages/DbComparePage');

const col = (name: string, typeAndLength = 'INTEGER') => ({ name, typeAndLength, nullable: 'Y', constraints: '', defaultVal: '', comment: '' });

describe('DB 비교 화면', () => {
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({ font: '', measureText: (text: string) => ({ width: text.length * 7 }) }) as never);
  });

  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.fetchDatabaseOptions.mockResolvedValue([{ vconnid: 's', vname: 'SRC', vdbschema: 'PUBLIC' }, { vconnid: 't', vname: 'TGT', vdbschema: 'PUBLIC' }]);
    api.fetchObjectTypes.mockResolvedValue({ list: [{ name: 'Table', contentid: 'table' }, { name: 'View', contentid: 'view' }], schemas: ['INFO', 'PUBLIC'] });
    api.fetchObjectMetadata.mockImplementation(async (vconnid: string, objectType: string) => {
      if (objectType === 'view') return vconnid === 's' ? [{ name: 'V1', createScript: 'select 1' }] : [{ name: 'V1', createScript: 'select 2' }];
      return vconnid === 's'
        ? [{ name: 'CUSTOMER', remarks: '고객', colList: [col('ID'), col('NAME', 'VARCHAR(10)')] }, { name: 'ONLY_SRC', colList: [col('ID')] }]
        : [{ name: 'CUSTOMER', remarks: '고객', colList: [col('ID'), col('NAME', 'VARCHAR(20)')] }, { name: 'ONLY_TGT', colList: [col('ID')] }];
    });
  });

  async function compare(objectType = 'table') {
    render(<DbComparePage />);
    await waitFor(() => expect(screen.getAllByRole('option', { name: 'SRC' }).length).toBeGreaterThan(0));
    fireEvent.change(screen.getByLabelText('원천'), { target: { value: 's' } });
    fireEvent.change(screen.getByLabelText('대상'), { target: { value: 't' } });
    // 스키마 기본값: DB 의 기본 스키마(PUBLIC)
    await waitFor(() => expect((screen.getByLabelText('원천 스키마') as HTMLSelectElement).value).toBe('PUBLIC'));
    await waitFor(() => expect((screen.getByLabelText('대상 스키마') as HTMLSelectElement).value).toBe('PUBLIC'));
    fireEvent.change(screen.getByLabelText('객체 유형'), { target: { value: objectType } });
    fireEvent.click(screen.getByRole('button', { name: '비교' }));
    await waitFor(() => expect(api.fetchObjectMetadata).toHaveBeenCalledTimes(2));
    return screen.findByRole('region', { name: '비교결과' });
  }

  /** 객체별 결과 한 줄(이름 단추가 든 줄) */
  const rowOf = (result: HTMLElement, name: string) => within(result).getByRole('button', { name }).closest('li') as HTMLElement;

  it('비교결과에 상태별 수, 비율, 객체별 결과를 보이고 펼치면 다른 점 표가 나온다', async () => {
    const result = await compare();
    expect(api.fetchObjectMetadata).toHaveBeenCalledWith('s', 'table', 'PUBLIC');
    await waitFor(() => expect(within(result).getByRole('button', { name: '다름 1' })).toBeTruthy());
    expect(within(result).getByRole('button', { name: '대상에 없음 1' })).toBeTruthy();
    expect(within(result).getByRole('button', { name: '원천에 없음 1' })).toBeTruthy();
    expect(within(result).getByRole('button', { name: '동일 0' })).toBeTruthy();
    expect(within(result).getByRole('img').getAttribute('aria-label')).toContain('다름 1(33%)');
    expect(result.textContent).toContain('원천 객체 2 · 대상 객체 2 · 비교 3');
    // 볼 일이 많은 것부터: 다름 → 대상에 없음 → 원천에 없음
    const names = within(within(result).getByRole('list', { name: '객체별 결과' })).getAllByRole('listitem').map((li) => li.querySelector('.font-mono')?.textContent);
    expect(names).toEqual(['CUSTOMER', 'ONLY_SRC', 'ONLY_TGT']);
    expect(rowOf(result, 'CUSTOMER').textContent).toContain('컬럼 1개 속성 다름');
    expect(rowOf(result, 'ONLY_SRC').textContent).toContain('대상 DB 에 없습니다');
    expect(screen.getAllByText('[2/2]')).toHaveLength(2);

    fireEvent.click(within(result).getByRole('button', { name: 'CUSTOMER 다른 점 펼치기' }));
    expect(rowOf(result, 'CUSTOMER').querySelector('table')?.textContent).toContain('VARCHAR(20)');
    // 타일을 누르면 그 결과만
    fireEvent.click(within(result).getByRole('button', { name: '대상에 없음 1' }));
    expect(within(result).getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(within(result).getByRole('button', { name: '전체 보기' }));
    expect(within(result).getAllByRole('listitem')).toHaveLength(3);

    fireEvent.click(within(result).getByRole('button', { name: 'CUSTOMER' }));
    const info = screen.getByRole('region', { name: '비교 정보' });
    expect(info.textContent).toContain('CUSTOMER <-> CUSTOMER');
    expect(within(info).getByLabelText('원천 컬럼')).toBeTruthy();
    expect(within(info).getByLabelText('대상 컬럼')).toBeTruthy();
  });

  it('HTML / Excel 결과를 파일로 내려받는다', async () => {
    const result = await compare();
    await waitFor(() => expect(within(result).getByRole('button', { name: '다름 1' })).toBeTruthy());
    const created: Blob[] = [];
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      created.push(blob as Blob);
      return 'blob:x';
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    fireEvent.click(within(result).getByRole('button', { name: 'HTML 다운로드' }));
    await waitFor(() => expect(created).toHaveLength(1));
    expect(created[0].type).toContain('text/html');
    expect(await created[0].text()).toContain('<h1>DB 비교 결과</h1>');
    fireEvent.click(within(result).getByRole('button', { name: 'Excel 다운로드' }));
    await waitFor(() => expect(created).toHaveLength(2));
    expect(created[1].type).toContain('spreadsheetml');
    expect(click).toHaveBeenCalledTimes(2);
    createUrl.mockRestore();
    click.mockRestore();
  });

  it('Reverse compare 는 원천과 대상을 바꾸고, 검색은 두 목록을 함께 거른다', async () => {
    const result = await compare();
    await waitFor(() => expect(rowOf(result, 'ONLY_SRC').textContent).toContain('대상에 없음'));
    fireEvent.click(screen.getByRole('button', { name: 'Reverse compare' }));
    // 원천 / 대상이 바뀌면 비교결과를 새로 그린다
    const current = () => screen.getByRole('region', { name: '비교결과' });
    await waitFor(() => expect(rowOf(current(), 'ONLY_TGT').textContent).toContain('대상에 없음'));
    expect(rowOf(current(), 'ONLY_SRC').textContent).toContain('원천에 없음');

    fireEvent.change(screen.getByLabelText('객체 검색'), { target: { value: 'only' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    await waitFor(() => expect(screen.getAllByText('[1/2]')).toHaveLength(2));
  });

  it('테이블이 아니면 DDL 을 비교 화면으로 본다', async () => {
    const result = await compare('view');
    await waitFor(() => expect(rowOf(result, 'V1').textContent).toContain('DDL 다름'));
    fireEvent.click(within(result).getByRole('button', { name: 'V1' }));
    expect(screen.getByTestId('diff').textContent).toBe('select 1|select 2');
  });
});
