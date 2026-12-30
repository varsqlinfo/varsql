import type { Article } from '@/common/board/apis';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BoardApi } from '@/common/board/apis';
import { BoardPanel } from '@/common/board/BoardPanel';
import { dbBoardWindowUrl } from '@/pages/database/board';

const article: Article = {
  articleId: 7,
  title: '공지 글',
  contents: '<p>본문</p>',
  commentCnt: 0,
  authorName: 'admin',
  noticeYn: 'N',
  modifyAuth: false,
  regDt: '2026-12-21',
  fileList: [],
};

/** 서버 대신 고정 글 한 건을 주는 게시판 API */
function fakeApi() {
  const api = new BoardApi('/databases/c1/board/articles', 'c1');
  vi.spyOn(api, 'list').mockResolvedValue({ list: [article], page: { totalCount: 1, currPage: 1, countPerPage: 10 } } as never);
  vi.spyOn(api, 'detail').mockResolvedValue(article);
  vi.spyOn(api, 'comments').mockResolvedValue([]);
  vi.spyOn(api, 'categories').mockResolvedValue([]);
  return api;
}

describe('게시판 새창보기', () => {
  it('목록에서는 글 번호 없이, 읽기에서는 그 글 번호로 새 창을 연다', async () => {
    const onNewWindow = vi.fn();
    render(<BoardPanel api={fakeApi()} onNewWindow={onNewWindow} />);
    await userEvent.click(screen.getByRole('button', { name: '새창보기' }));
    expect(onNewWindow).toHaveBeenLastCalledWith();

    await userEvent.click(await screen.findByRole('button', { name: /공지 글/ }));
    await screen.findByRole('region', { name: '글 읽기' });
    await userEvent.click(screen.getByRole('button', { name: '새창보기' }));
    expect(onNewWindow).toHaveBeenLastCalledWith(7);
  });

  it('onNewWindow 가 없으면(매니저 화면 등) 버튼이 없다', () => {
    render(<BoardPanel api={fakeApi()} />);
    expect(screen.queryByRole('button', { name: '새창보기' })).toBeNull();
  });

  it('initialArticleId 면 그 글을 먼저 연다', async () => {
    render(<BoardPanel api={fakeApi()} initialArticleId={7} />);
    expect(await screen.findByRole('region', { name: '글 읽기' })).toBeTruthy();
  });

  it('새 창 주소는 conuid 와 글 번호를 쿼리로 넘긴다', () => {
    expect(dbBoardWindowUrl('c1')).toMatch(/\/database\/board\?conuid=c1$/);
    expect(dbBoardWindowUrl('c1', 7)).toMatch(/\/database\/board\?conuid=c1&articleId=7$/);
  });
});
