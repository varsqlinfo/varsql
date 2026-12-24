import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { apiGet, button, confirm, expectToast, fillForm, grid, open, openRow, readForm, searchList, TAG } from './support';

interface Article {
  articleId: number;
  title: string;
  noticeYn: string;
  contents?: string;
  commentCnt?: number;
}

interface Qna {
  qnaid: string;
  title: string;
  question: string;
  answer?: string | null;
}

/** 리치 편집기(iframe)에 직접 입력한다 */
async function typeRich(page: Page, frameSelector: string, text: string): Promise<void> {
  const body = page.frameLocator(frameSelector).locator('body');
  await body.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(text);
}

test('매니저 > 게시판 관리: 글쓰기 → 저장 → 고치기 → 댓글 → 삭제', async ({ page }) => {
  const title = `게시글-${TAG}`;
  await open(page, 'manager/boards');
  const detail = page.getByRole('region', { name: '글 상세', exact: true });
  // 글쓰기는 상세 영역에 있다
  await expect(button(detail, '글쓰기')).toBeVisible();
  await expect(grid(page, '글 목록').getByRole('button', { name: '글쓰기' })).toHaveCount(0);
  const vconnid = ((await apiGet(page, '/manager/common/database-options')).list as { vconnid: string }[])[0].vconnid;
  const articles = async () => (((await apiGet(page, `/manager/boards/${vconnid}/articles`, { page: 1, pageSize: 20, searchValue: title })).list ?? []) as Article[]).filter((item) => item.title.includes(title));
  const article = async (id: number) => (await apiGet(page, `/manager/boards/${vconnid}/articles/${id}`)).item as Article;

  await button(detail, '글쓰기').click();
  await detail.locator('#board-title').fill(title);
  await detail.locator('#board-notice').check();
  await expect(detail.locator('#board-contents_ifr')).toBeVisible({ timeout: 30_000 });
  await typeRich(page, '#board-contents_ifr', `본문 ${TAG} <script> & 특수문자`);
  await button(detail, '저장').click();
  await expectToast(page, '저장했습니다.');
  const [created] = await articles();
  expect(created).toMatchObject({ title, noticeYn: 'Y' });
  const saved = await article(created.articleId);
  expect(saved.contents).toContain(`본문 ${TAG}`);
  // 입력한 태그는 글자로 저장된다(실행되지 않는다)
  expect(saved.contents).not.toContain('<script>');

  // 목록에서 열어 내용을 보고 고친다
  await searchList(page, '제목 / 내용', title);
  await openRow(page, `[공지] ${title}`);
  await expect(detail.getByRole('heading', { name: new RegExp(title) })).toBeVisible();
  await expect(detail.getByText(`본문 ${TAG}`)).toBeVisible();
  await button(detail, '고치기').click();
  await expect(detail.locator('#board-title')).toHaveValue(title);
  await expect(detail.locator('#board-notice')).toBeChecked();
  await detail.locator('#board-title').fill(`${title}-수정`);
  await detail.locator('#board-notice').uncheck();
  await expect(detail.locator('#board-contents_ifr')).toBeVisible({ timeout: 30_000 });
  await typeRich(page, '#board-contents_ifr', `바꾼 본문 ${TAG}`);
  await button(detail, '저장').click();
  await expectToast(page, '저장했습니다.');
  const updated = await article(created.articleId);
  expect(updated).toMatchObject({ title: `${title}-수정`, noticeYn: 'N' });
  expect(updated.contents).toContain(`바꾼 본문 ${TAG}`);
  expect(updated.contents).not.toContain(`>본문 ${TAG}`);

  // 댓글
  await expect(detail.getByText(`바꾼 본문 ${TAG}`)).toBeVisible();
  const commentFrame = detail.locator('iframe').last();
  await expect(commentFrame).toBeVisible({ timeout: 30_000 });
  await commentFrame.contentFrame().locator('body').click();
  await page.keyboard.insertText(`댓글 ${TAG}`);
  await button(detail, '댓글 쓰기').click();
  await expect(detail.getByRole('region', { name: '댓글' }).getByText(`댓글 ${TAG}`)).toBeVisible();
  await expect.poll(async () => (await articles())[0]?.commentCnt).toBe(1);

  await detail.getByRole('button', { name: '삭제', exact: true }).first().click();
  await confirm(page, '삭제');
  await expectToast(page, '삭제했습니다.');
  await expect.poll(async () => (await articles()).length).toBe(0);
});

test('매니저 > Q&A 관리: 문의 등록(사용자 화면) → 답변 입력 → 저장 → 수정', async ({ page }) => {
  const title = `문의-${TAG}`;
  const question = `질문 내용 ${TAG}\n둘째 줄`;
  const find = async () => (((await apiGet(page, '/manager/qna', { page: 1, pageSize: 20, searchValue: title, search_category: 'ALL' })).list ?? []) as Qna[]).find((item) => item.title === title);

  // 답변할 문의를 사용자 화면에서 직접 등록한다
  await open(page, 'user/preferences/qna');
  const ask = page.getByRole('region', { name: '새 문의', exact: true });
  await ask.locator('[name="title"]').fill(title);
  await ask.locator('[name="question"]').fill(question);
  await button(ask, '저장').click();
  await expectToast(page, '문의를 등록했습니다.');
  const created = await find();
  expect(created).toMatchObject({ title, question });
  expect(created?.answer ?? '').toBe('');

  await open(page, 'manager/qna');
  const detail = page.getByRole('region', { name: '문의 내용', exact: true });
  await searchList(page, '제목 / 내용', title);
  await openRow(page, title);
  await expect(detail.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await expect(detail.getByText(`질문 내용 ${TAG}`)).toBeVisible();
  const answer = `답변 ${TAG}\n둘째 줄`;
  await fillForm(detail, { answer });
  await button(detail, '답변 저장').click();
  await expectToast(page, '답변을 저장했습니다.');
  expect(await find()).toMatchObject({ title, question, answer });

  await searchList(page, '제목 / 내용', title);
  await openRow(page, title);
  await expect.poll(() => readForm(detail, ['answer'])).toEqual({ answer });
  await fillForm(detail, { answer: `바꾼 답변 ${TAG}` });
  await button(detail, '답변 저장').click();
  await expectToast(page, '답변을 저장했습니다.');
  expect(await find()).toMatchObject({ title, question, answer: `바꾼 답변 ${TAG}` });
  // 답변이 달린 문의는 화면에서 지울 수 없어 테스트 서버에 남는다
});
