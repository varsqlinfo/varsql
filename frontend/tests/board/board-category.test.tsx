import type { Article, ArticleCategory } from '@/common/board/apis';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BoardApi, categoryLabel } from '@/common/board/apis';
import { BoardPanel } from '@/common/board/BoardPanel';

const CATEGORIES: ArticleCategory[] = [
  { codeId: 'c-general', code: 'general', codeName: '일반' },
  { codeId: 'c-tip', code: 'tip', codeName: null },
];

function article(articleId: number, title: string, articleCatg: string | null): Article {
  return { articleId, title, contents: '<p>본문</p>', commentCnt: 0, authorName: 'admin', noticeYn: 'N', articleCatg, modifyAuth: true, regDt: '2026-12-30', fileList: [] };
}

const ARTICLES = [article(1, '일반 글', 'c-general'), article(2, '팁 글', 'c-tip'), article(3, '카테고리 없는 글', null), article(4, '안 쓰는 카테고리 글', 'c-old')];

/** 서버 대신 고정 글과 카테고리를 주는 게시판 API */
function fakeApi(categories = CATEGORIES) {
  const api = new BoardApi('/databases/c1/board/articles', 'c1');
  const list = vi.spyOn(api, 'list').mockImplementation(async (_query, articleCatg = '') => ({
    list: ARTICLES.filter((item) => !articleCatg || item.articleCatg === articleCatg),
    pagination: null,
  }) as never);
  vi.spyOn(api, 'categories').mockResolvedValue(categories);
  vi.spyOn(api, 'detail').mockImplementation(async (articleId) => ARTICLES.find((item) => item.articleId === articleId) as Article);
  vi.spyOn(api, 'comments').mockResolvedValue([]);
  const save = vi.spyOn(api, 'save').mockResolvedValue();
  return { api, list, save };
}

describe('게시글 카테고리', () => {
  it('표시 이름은 코드명, 없으면 코드. 모르는 값은 빈 값', () => {
    expect(categoryLabel(CATEGORIES, 'c-general')).toBe('일반');
    expect(categoryLabel(CATEGORIES, 'c-tip')).toBe('tip');
    expect(categoryLabel(CATEGORIES, 'c-old')).toBe('');
    expect(categoryLabel(CATEGORIES, null)).toBe('');
  });

  it('목록에서 카테고리를 고르면 그 카테고리로 다시 조회한다', async () => {
    const { api, list } = fakeApi();
    render(<BoardPanel api={api} />);
    const select = await screen.findByRole('combobox', { name: '카테고리' });
    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual(['전체 카테고리', '일반', 'tip']);
    expect(await screen.findByRole('button', { name: /카테고리 없는 글/ })).toBeTruthy();
    // 글 앞에 카테고리 이름을 보여 준다(고를 수 없는 값은 표시하지 않는다)
    expect(screen.getAllByTestId('article-category').map((badge) => badge.textContent)).toEqual(['일반', 'tip']);

    await userEvent.selectOptions(select, 'c-tip');
    await waitFor(() => expect(list.mock.calls.at(-1)?.[1]).toBe('c-tip'));
    await waitFor(() => expect(screen.queryByRole('button', { name: /일반 글/ })).toBeNull());
    expect(screen.getByRole('button', { name: /팁 글/ })).toBeTruthy();

    await userEvent.selectOptions(select, '');
    await waitFor(() => expect(list.mock.calls.at(-1)?.[1]).toBe(''));
  });

  it('카테고리가 없으면 선택 상자를 두지 않는다', async () => {
    const { api } = fakeApi([]);
    render(<BoardPanel api={api} />);
    await screen.findByRole('button', { name: /일반 글/ });
    expect(screen.queryByRole('combobox', { name: '카테고리' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '글쓰기' }));
    expect(screen.queryByLabelText('카테고리')).toBeNull();
  });

  it('글을 쓸 때 고른 카테고리를 함께 저장한다', async () => {
    const { api, save } = fakeApi();
    render(<BoardPanel api={api} />);
    await userEvent.click(await screen.findByRole('button', { name: '글쓰기' }));
    await userEvent.type(screen.getByLabelText(/제목/), '새 글');
    await userEvent.selectOptions(await screen.findByLabelText('카테고리'), 'c-general');
    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][0]).toMatchObject({ title: '새 글', articleCatg: 'c-general' });
  });

  it('고칠 때 지금은 고를 수 없는 카테고리도 그대로 둘 수 있다', async () => {
    const { api, save } = fakeApi();
    render(<BoardPanel api={api} initialArticleId={4} />);
    await userEvent.click(await screen.findByRole('button', { name: '고치기' }));
    const select = await screen.findByLabelText('카테고리') as HTMLSelectElement;
    await waitFor(() => expect(within(select).getAllByRole('option').map((option) => (option as HTMLOptionElement).value)).toEqual(['', 'c-old', 'c-general', 'c-tip']));
    expect(select.value).toBe('c-old');
    await userEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][0]).toMatchObject({ articleCatg: 'c-old' });
  });
});
