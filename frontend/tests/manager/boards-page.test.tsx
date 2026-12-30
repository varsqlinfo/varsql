import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BoardApi } from '@/common/board/apis';

const api = vi.hoisted(() => ({ fetchDatabaseOptions: vi.fn() }));
const grid = vi.hoisted(() => ({ reloads: 0 }));

vi.mock('@/pages/manager/apis', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }));
vi.mock('@/common/components/ConfirmDialog', () => ({ confirmDialog: vi.fn(async () => true) }));
// 그리드 대신: load 결과를 줄 버튼으로 그리고, toolbar 버튼과 reload 를 흉내 낸다
vi.mock('@/common/components/grid/ListGrid', async () => {
  const { forwardRef, useEffect, useImperativeHandle, useState } = await import('react');
  type Props = {
    label: string;
    load: (query: unknown) => Promise<{ list: Record<string, unknown>[] }>;
    deps: unknown[];
    buttons?: { name: string; label: string; onClick: () => void }[];
    dropdowns?: { name: string; label?: string; options: { label: string; value: string }[]; value?: string; onChange: (value: string) => void }[];
    onRowClick: (item: Record<string, unknown>) => void;
  };
  return {
    ListGrid: forwardRef(({ label, load, deps, buttons, dropdowns, onRowClick }: Props, ref) => {
      const [rows, setRows] = useState<Record<string, unknown>[]>([]);
      const [seq, setSeq] = useState(0);
      useImperativeHandle(ref, () => ({
        reload: () => {
          grid.reloads += 1;
          setSeq((value) => value + 1);
        },
      }));
      useEffect(() => {
        void load({}).then((result) => setRows(result.list));
      }, [...deps, seq]);
      return (
        <div role="region" aria-label={label}>
          {(dropdowns ?? []).map((dropdown) => (
            <select key={dropdown.name} aria-label={dropdown.label} value={dropdown.value} onChange={(e) => dropdown.onChange(e.target.value)}>
              {dropdown.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          ))}
          {(buttons ?? []).map((button) => <button key={button.name} type="button" onClick={button.onClick}>{button.label}</button>)}
          {rows.map((row) => (
            <button key={String(row.articleId)} type="button" onClick={() => onRowClick(row)}>
              {row.categoryText ? `(${String(row.categoryText)}) ` : ''}
              {String(row.titleText)}
            </button>
          ))}
        </div>
      );
    }),
  };
});

const { default: BoardsPage, articleTitle } = await import('@/pages/manager/pages/BoardsPage');

const ARTICLES = [
  { articleId: 1, title: '점검 안내', noticeYn: 'Y', commentCnt: 2, authorName: '관리자', regDt: '2026-12-20', contents: '점검 **안내**', modifyAuth: true, fileList: [] },
  { articleId: 2, title: '질문', noticeYn: 'N', commentCnt: 0, authorName: '사용자', regDt: '2026-12-19', contents: '내용', modifyAuth: false, fileList: [] },
];

describe('게시판 관리(왼쪽 목록 / 오른쪽 상세)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    grid.reloads = 0;
    api.fetchDatabaseOptions.mockResolvedValue([{ vconnid: '00001', vname: 'testdb' }]);
    vi.spyOn(BoardApi.prototype, 'list').mockResolvedValue({ list: ARTICLES as never, pagination: null } as never);
    vi.spyOn(BoardApi.prototype, 'categories').mockResolvedValue([]);
    vi.spyOn(BoardApi.prototype, 'detail').mockImplementation(async (id: number) => ARTICLES.find((item) => item.articleId === id) as never);
    vi.spyOn(BoardApi.prototype, 'comments').mockResolvedValue([]);
    vi.spyOn(BoardApi.prototype, 'saveComment').mockResolvedValue();
    vi.spyOn(BoardApi.prototype, 'remove').mockResolvedValue();
    vi.spyOn(BoardApi.prototype, 'save').mockResolvedValue();
  });

  it('목록 제목에 공지와 댓글 수를 붙인다', () => {
    expect(articleTitle({ title: 'a', noticeYn: 'Y', commentCnt: 3 })).toBe('[공지] a [3]');
    expect(articleTitle({ title: 'b', noticeYn: 'N', commentCnt: 0 })).toBe('b');
  });

  it('카테고리를 고르면 그 카테고리의 글만 조회하고, 목록에 카테고리 이름을 보여 준다', async () => {
    vi.spyOn(BoardApi.prototype, 'categories').mockResolvedValue([{ codeId: 'c1', code: 'tip', codeName: '팁' }] as never);
    const listApi = vi.spyOn(BoardApi.prototype, 'list').mockResolvedValue({ list: [{ ...ARTICLES[1], articleCatg: 'c1' }] as never, pagination: null } as never);
    render(<BoardsPage />);
    const list = await screen.findByRole('region', { name: '글 목록' });
    expect(await within(list).findByRole('button', { name: '(팁) 질문' })).toBeTruthy();
    expect(listApi.mock.calls.at(-1)?.[1]).toBe('');
    fireEvent.change(within(list).getByRole('combobox', { name: '카테고리' }), { target: { value: 'c1' } });
    await waitFor(() => expect(listApi.mock.calls.at(-1)?.[1]).toBe('c1'));
  });

  it('글을 고르면 오른쪽에 상세가 나오고 목록은 그대로 남는다', async () => {
    render(<BoardsPage />);
    const list = await screen.findByRole('region', { name: '글 목록' });
    const detail = screen.getByRole('region', { name: '글 상세' });
    await waitFor(() => expect(detail.textContent).toContain('왼쪽 목록에서 글을 고르거나'));
    fireEvent.click(await within(list).findByRole('button', { name: '[공지] 점검 안내 [2]' }));
    await waitFor(() => expect(within(detail).getByRole('heading', { name: /점검 안내/ })).toBeTruthy());
    // 나란히 보는 화면이라 [목록] 버튼은 없다
    expect(within(detail).queryByRole('button', { name: '목록' })).toBeNull();
    expect(within(list).getByRole('button', { name: '질문' })).toBeTruthy();

    // 다른 글을 고르면 상세가 바뀐다
    fireEvent.click(within(list).getByRole('button', { name: '질문' }));
    await waitFor(() => expect(within(detail).getByRole('heading', { name: '질문' })).toBeTruthy());
    expect(within(detail).queryByRole('button', { name: '삭제' })).toBeNull();
  });

  it('댓글을 쓰면 목록을 다시 읽고, 지우면 상세를 비운다', async () => {
    render(<BoardsPage />);
    const list = await screen.findByRole('region', { name: '글 목록' });
    const detail = screen.getByRole('region', { name: '글 상세' });
    fireEvent.click(await within(list).findByRole('button', { name: '[공지] 점검 안내 [2]' }));
    await within(detail).findByRole('heading', { name: /점검 안내/ });
    fireEvent.change(within(detail).getByLabelText('댓글 쓰기'), { target: { value: '확인했습니다' } });
    fireEvent.click(within(detail).getByRole('button', { name: '댓글 쓰기' }));
    await waitFor(() => expect(grid.reloads).toBe(1));

    fireEvent.click(within(detail).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(BoardApi.prototype.remove).toHaveBeenCalledWith(1));
    await waitFor(() => expect(detail.textContent).toContain('왼쪽 목록에서 글을 고르거나'));
    expect(grid.reloads).toBe(2);
  });

  it('[글쓰기] 는 상세 영역에 있고, 오른쪽에 쓰기 화면을 열고 저장하면 목록을 다시 읽는다', async () => {
    render(<BoardsPage />);
    const list = await screen.findByRole('region', { name: '글 목록' });
    const detail = screen.getByRole('region', { name: '글 상세' });
    // 새로 만들기(글쓰기)는 목록이 아니라 상세 영역에 둔다
    fireEvent.click(await within(detail).findByRole('button', { name: '글쓰기' }));
    expect(within(list).queryByRole('button', { name: '글쓰기' })).toBeNull();
    expect(await within(detail).findByRole('region', { name: '글쓰기' })).toBeTruthy();
    fireEvent.change(within(detail).getByLabelText(/제목/), { target: { value: '새 글' } });
    fireEvent.click(within(detail).getByRole('button', { name: '저장' }));
    await waitFor(() => expect(BoardApi.prototype.save).toHaveBeenCalled());
    await waitFor(() => expect(grid.reloads).toBe(1));
    expect(detail.textContent).toContain('왼쪽 목록에서 글을 고르거나');
  });
});
