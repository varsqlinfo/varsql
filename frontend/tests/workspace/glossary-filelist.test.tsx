import type * as fileApi from '@/pages/database/workspace/sqlFileApis';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSqlTabStore, SqlTabContext } from '@/pages/database/workspace/sqlTabs';

// 공통 목록 그리드(toolbar 검색 + 서버 페이지)에 넘기는 값만 본다
const gridProps = vi.hoisted(() => ({ current: null as null | Record<string, unknown> }));
vi.mock('@/common/components/grid/ListGrid', () => ({
  ListGrid: (props: Record<string, unknown>) => {
    gridProps.current = props;
    return <div data-testid="grid" />;
  },
}));

const editorInsert = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({ conuid: 'C1', editorInsert: null as unknown }));
vi.mock('@/pages/database/workspace/store', () => ({ useWorkspace: (selector: (value: typeof state) => unknown) => selector(state) }));
const searchGlossary = vi.hoisted(() => vi.fn());
vi.mock('@/pages/database/workspace/apis/tools', () => ({ searchGlossary, searchSqlHistory: vi.fn() }));
vi.mock('@/common/board/BoardPanel', () => ({ BoardPanel: () => null }));
vi.mock('@/pages/database/board', () => ({ openDbBoardWindow: vi.fn() }));
const fetchSqlFileList = vi.hoisted(() => vi.fn());
vi.mock('@/pages/database/workspace/sqlFileApis', () => ({ fetchSqlFileList }));

const { GlossaryPanel } = await import('@/pages/database/workspace/panels/PluginPanels');
const { SqlFileListPane } = await import('@/pages/database/workspace/components/SqlFileListPane');
const { readSide, SIDE_KEYS, SideBar, writeSide } = await import('@/pages/database/workspace/components/SideBar');

describe('용어집(그리드)', () => {
  beforeEach(() => {
    state.editorInsert = editorInsert;
    editorInsert.mockClear();
    searchGlossary.mockReset().mockResolvedValue({
      list: [{ wordIdx: 1, word: '상품', wordEn: 'product', wordAbbr: 'PRD', wordDesc: '' }, { wordIdx: 2, word: '재고', wordEn: 'stock', wordAbbr: '', wordDesc: '' }],
      page: { totalCount: 2, currPage: 1, countPerPage: 20 },
    });
  });

  it('그리드 toolbar 검색 / 서버 페이지로 조회하고, 더블클릭하면 약어(없으면 영문)를 편집기에 넣는다', async () => {
    render(<GlossaryPanel panel={{ height: 300 } as never} />);
    expect(screen.getByTestId('grid')).toBeTruthy();
    const props = gridProps.current as { fields: { name: string }[]; searchPlaceholder: string; pageSize: number; height: number; load: (query: unknown) => Promise<unknown>; onRowDblClick: (item: unknown) => void };
    expect(props.fields.map((field) => field.name)).toEqual(['word', 'wordEn', 'wordAbbr', 'wordDesc']);
    // 검색 줄은 그리드 toolbar(검색어는 서버 조회 조건으로 간다)
    expect(props.searchPlaceholder).toBe('용어 / 영문 / 약어');
    expect(props.pageSize).toBe(20);
    expect(props.height).toBe(300);
    const query = { page: 2, countPerPage: 20, searchVal: 'prd' };
    await props.load(query);
    expect(searchGlossary).toHaveBeenCalledWith('C1', query);

    props.onRowDblClick({ wordIdx: 1, word: '상품', wordEn: 'product', wordAbbr: 'PRD' });
    expect(editorInsert).toHaveBeenLastCalledWith('PRD');
    props.onRowDblClick({ wordIdx: 2, word: '재고', wordEn: 'stock', wordAbbr: '' });
    expect(editorInsert).toHaveBeenLastCalledWith('stock');
  });
});

describe('SQL 파일 목록(편집기 옆)', () => {
  const FILES = [{ sqlId: 'A', sqlTitle: 'first.sql' }, { sqlId: 'B', sqlTitle: 'second.sql' }];

  it('입력하는 대로 거르고, 누르면 파일을 연다. 이름 바꾸기는 편집기로 넘긴다', async () => {
    fetchSqlFileList.mockResolvedValue(FILES);
    const store = createSqlTabStore('C1', {} as unknown as typeof fileApi);
    const openFile = vi.fn().mockResolvedValue(undefined);
    store.setState({ openFile });
    const onRename = vi.fn();
    render(<SqlTabContext value={store}><SqlFileListPane conuid="C1" onRename={onRename} /></SqlTabContext>);
    expect(await screen.findByText('first.sql')).toBeTruthy();
    expect(fetchSqlFileList).toHaveBeenCalledWith('C1', '');

    await userEvent.type(screen.getByRole('textbox', { name: 'SQL 파일 검색' }), 'SEC');
    await waitFor(() => expect(screen.queryByText('first.sql')).toBeNull());
    await userEvent.click(screen.getByText('second.sql'));
    expect(openFile).toHaveBeenCalledWith('B');
    await userEvent.click(screen.getByRole('button', { name: 'second.sql 이름 바꾸기' }));
    expect(onRename).toHaveBeenCalledWith(FILES[1]);

    await userEvent.type(screen.getByRole('textbox', { name: 'SQL 파일 검색' }), 'zzz');
    expect(await screen.findByText('검색 결과가 없습니다.')).toBeTruthy();
  });

  it('세로 줄: 버튼을 누르면 옆에 패널이 펴지고 다시 누르면 접힌다. 항목을 더하면 버튼이 늘어난다', async () => {
    const onChange = vi.fn();
    const items = [
      { id: 'file', label: 'File', title: 'SQL 파일 목록', render: () => <p>파일 패널</p> },
      { id: 'more', label: 'More', render: () => <p>다른 패널</p> },
    ];
    const view = render(<SideBar items={items} active={null} onChange={onChange} />);
    expect(screen.getByRole('toolbar').getAttribute('aria-orientation')).toBe('vertical');
    expect(screen.queryByText('파일 패널')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'SQL 파일 목록' }));
    expect(onChange).toHaveBeenLastCalledWith('file');

    view.rerender(<SideBar items={items} active="file" onChange={onChange} />);
    expect(screen.getByText('파일 패널')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'SQL 파일 목록' }).getAttribute('aria-pressed')).toBe('true');
    // 다른 항목으로 바꾸기 / 같은 버튼으로 접기
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(onChange).toHaveBeenLastCalledWith('more');
    await userEvent.click(screen.getByRole('button', { name: 'SQL 파일 목록' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('펴 둔 항목을 기억한다', () => {
    writeSide(SIDE_KEYS.editor, 'file');
    expect(readSide(SIDE_KEYS.editor)).toBe('file');
    // 세로 줄마다 따로 기억한다
    expect(readSide(SIDE_KEYS.result)).toBeNull();
    writeSide(SIDE_KEYS.editor, null);
    expect(readSide(SIDE_KEYS.editor)).toBeNull();
  });
});
