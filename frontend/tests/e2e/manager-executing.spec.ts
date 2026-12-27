import type { Browser, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { account, apiGet, button, confirm, expectToast, grid, login, open, readState, row, TAG } from './support';

interface Executing {
  reqUid: string;
  executeStatements?: { sql?: string }[];
}

// 오래 걸리는 SQL(H2): 취소하지 않으면 끝나지 않는다
const slowSql = (mark: string) => `select count(*) as ${mark} from system_range(1, 200000) a, system_range(1, 200000) b`;

/** 사용자 계정으로 SQL 작업 화면의 실행 API 를 불러 오래 걸리는 SQL 을 돌려 둔다(끝나면 window 에 결과를 남긴다) */
async function startSlowSql(userPage: Page, reqUid: string, mark: string): Promise<void> {
  const conuid = String(readState().userConuid);
  // 사용자 DB 목록은 접속 목록을 불러올 때 세션에 올라간다(메인 화면이 하는 일). 로그인 직후 화면을 옮기면 그 요청이 끊길 수 있어 여기서 먼저 불러 둔다
  await userPage.evaluate(async () => {
    await fetch('/varsql/api/user/connections', { headers: { 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'include' });
  });
  await userPage.evaluate(({ conuid, reqUid, sql }) => {
    const token = (document.cookie.match(/(?:^|; )varsql_ct=([^;]*)/) ?? [])[1];
    const body = new URLSearchParams({ sql, limit: '10', requid$$: reqUid });
    const done = window as unknown as Record<string, unknown>;
    done[reqUid] = 'running';
    void fetch(`/varsql/api/databases/${conuid}/sql/execute`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/x-www-form-urlencoded', ...(token ? { varsql_ct: decodeURIComponent(token) } : {}) },
      body,
    }).then((response) => response.text()).then((text) => {
      done[reqUid] = `done:${text.slice(0, 300)}`;
    }).catch((e: Error) => {
      done[reqUid] = `error:${e.message}`;
    });
  }, { conuid, reqUid, sql: slowSql(mark) });
}

const stateOf = (userPage: Page, reqUid: string) => userPage.evaluate((key) => String((window as unknown as Record<string, unknown>)[key]), reqUid);
const executing = async (page: Page) => ((await apiGet(page, '/manager/stats/executing')).list ?? []) as Executing[];

async function userSession(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ baseURL, locale: 'ko-KR', storageState: { cookies: [], origins: [] } });
  const userPage = await context.newPage();
  await login(userPage, account('user'));
  return userPage;
}

test('매니저 > 실행 중인 SQL: 한 건 취소', async ({ page, browser, baseURL }) => {
  const reqUid = `one${TAG}`;
  const userPage = await userSession(browser, baseURL);
  await startSlowSql(userPage, reqUid, 'c1');
  await open(page, 'manager/stats/executing');
  await expect.poll(async () => (await executing(page)).some((item) => item.reqUid === reqUid), { timeout: 20_000 }).toBe(true);

  await button(page, '새로 고침').click();
  const list = grid(page, '실행 중인 SQL');
  await expect(row(list, reqUid)).toBeVisible();
  await expect(row(list, reqUid)).toContainText('system_range');
  // 자동 새로 고침으로 행이 다시 그려지지 않게 멈춘 뒤 누른다
  await button(page, '멈춤').click();
  await row(list, reqUid).getByText('취소', { exact: true }).click();
  await confirm(page, '취소 실행');
  await expectToast(page, '취소를 요청했습니다.');

  // 목록에서 사라지고, 사용자의 실행 요청도 끝난다(취소 오류로 돌아온다)
  await expect.poll(async () => (await executing(page)).some((item) => item.reqUid === reqUid), { timeout: 20_000 }).toBe(false);
  await expect(row(list, reqUid)).toHaveCount(0);
  await expect.poll(() => stateOf(userPage, reqUid), { timeout: 30_000 }).not.toBe('running');
  await userPage.context().close();
});

test('매니저 > 실행 중인 SQL: 모두 취소', async ({ page, browser, baseURL }) => {
  const ids = [`alla${TAG}`, `allb${TAG}`];
  const userPage = await userSession(browser, baseURL);
  await startSlowSql(userPage, ids[0], 'c2');
  await startSlowSql(userPage, ids[1], 'c3');
  await open(page, 'manager/stats/executing');
  await expect.poll(async () => (await executing(page)).filter((item) => ids.includes(item.reqUid)).length, { timeout: 20_000 }).toBe(2);

  await button(page, '새로 고침').click();
  const list = grid(page, '실행 중인 SQL');
  await expect(row(list, ids[0])).toBeVisible();
  await expect(row(list, ids[1])).toBeVisible();
  await button(page, '모두 취소').click();
  await confirm(page, '취소 실행');
  await expectToast(page, '취소를 요청했습니다.');

  await expect.poll(async () => (await executing(page)).length, { timeout: 20_000 }).toBe(0);
  await expect(list.locator('tr.dg-row', { hasText: TAG })).toHaveCount(0);
  for (const reqUid of ids) await expect.poll(() => stateOf(userPage, reqUid), { timeout: 30_000 }).not.toBe('running');
  await userPage.context().close();
});
