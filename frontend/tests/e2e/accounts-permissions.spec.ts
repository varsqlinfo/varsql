import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { apiFind, apiGet, button, checkRow, confirm, expectToast, fillForm, grid, open, openRow, row, searchList, TAG, transfer } from './support';

interface User {
  viewid: string;
  uid: string;
  uname: string;
  uemail?: string;
  orgNm?: string;
  userRole: string;
  acceptYn: boolean;
  blockYn: boolean;
}

interface Detail {
  item?: User;
  metadata?: { dbConnList?: { vconnid: string; blockYn: string }[]; dbGroup?: { groupId: string; groupName: string }[] };
}

// 이 파일의 테스트는 앞 단계가 만든 계정을 이어서 쓴다
test.describe.configure({ mode: 'serial' });

const uid = `u${TAG}`;
const uname = `사용자${TAG}`;
const groupName = `권한그룹-${TAG}`;
const label = `${uname}(${uid})`;

const findUser = (page: Page) => apiFind<User>(page, '/manager/users', (item) => item.uid === uid, { searchValue: uid });
const isManager = async (page: Page) => !!await apiFind<User>(page, '/admin/managers', (item) => item.uid === uid, { searchValue: uid });

async function userDetail(page: Page): Promise<NonNullable<Detail['metadata']>> {
  const user = await findUser(page);
  const base = new URL(page.url());
  const response = await page.request.get(`${base.origin}/varsql/api/manager/users/${user!.viewid}`, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
  return ((await response.json() as { body?: Detail }).body?.metadata) ?? {};
}

test('가입 화면: 직접 입력해 가입한다(로그인하지 않은 새 창)', async ({ browser, baseURL, page }) => {
  const context = await browser.newContext({ baseURL, locale: 'ko-KR', storageState: { cookies: [], origins: [] } });
  const guest = await context.newPage();
  await guest.goto('join');
  await guest.locator('[name="uid"]').fill(uid);
  await guest.locator('[name="uname"]').fill(uname);
  await guest.locator('[name="uemail"]').fill(`${uid}@example.invalid`);
  await guest.locator('[name="orgNm"]').fill(`조직-${TAG}`);
  // 테스트 계정의 비밀번호는 이번 실행에서만 쓰는 값
  await guest.locator('[name="upw"]').fill(`Pw!${TAG}`);
  await guest.locator('[name="confirmUpw"]').fill(`Pw!${TAG}`);
  await guest.locator('button[type="submit"]').click();
  await guest.waitForURL((url) => !url.pathname.endsWith('/join'));
  await context.close();

  await open(page, 'manager');
  const saved = await findUser(page);
  expect(saved).toMatchObject({ uid, uname, uemail: `${uid}@example.invalid`, orgNm: `조직-${TAG}`, acceptYn: false, blockYn: false });
});

test('매니저 > 사용자 관리: 승인 → 차단 → 차단 해제 → 비밀번호 초기화', async ({ page }) => {
  await open(page, 'manager');
  const list = grid(page, '사용자 목록');
  const detail = page.getByRole('region', { name: '사용자 상세', exact: true });
  await searchList(page, '이름 / 아이디', uid);
  // 검색 결과로 목록이 다시 그려진 뒤에 체크한다(그 전에 체크하면 지워진다)
  await expect(list.locator('.dg-row-check .dg-checkbox')).toHaveCount(1);
  await expect(row(list, uid)).toBeVisible();

  await checkRow(list, uid);
  await list.getByRole('button', { name: '승인', exact: true }).click();
  await confirm(page, '승인');
  await expectToast(page, '승인했습니다.');
  expect(await findUser(page)).toMatchObject({ acceptYn: true, userRole: 'USER' });

  // 상세: 가입할 때 입력한 값이 보인다
  await openRow(list, uid);
  await expect(detail.getByRole('heading', { name: `${uname} (${uid})` })).toBeVisible();
  const info = detail.getByRole('table', { name: '사용자 정보' });
  await expect(info).toContainText(`${uid}@example.invalid`);
  await expect(info).toContainText(`조직-${TAG}`);

  await button(detail, '사용자 차단').click();
  await confirm(page, '차단');
  await expectToast(page, '차단했습니다.');
  expect(await findUser(page)).toMatchObject({ blockYn: true });
  await button(detail, '차단 해제').click();
  await expectToast(page, '차단을 풀었습니다.');
  expect(await findUser(page)).toMatchObject({ blockYn: false });

  // 비밀번호 초기화: 임시 비밀번호가 한 번 보인다(값은 기록하지 않는다)
  await row(list, uid).getByText('초기화', { exact: true }).click();
  await confirm(page, '초기화');
  const temp = page.getByRole('dialog').getByLabel('임시 비밀번호');
  await expect(temp).toHaveValue(/.{4,}/);
  await button(page.getByRole('dialog'), '닫기').last().click();
});

test('관리자 > 매니저 권한 관리 · Database & 매니저 관리: 지정 → DB 매니저 지정 → 빼기', async ({ page }) => {
  await open(page, 'admin/managers');
  const candidates = page.getByRole('region', { name: '사용자 목록', exact: true });
  const managers = page.getByRole('region', { name: '매니저 목록', exact: true });
  await candidates.getByPlaceholder('이름 / 아이디').fill(uid);
  await candidates.getByPlaceholder('이름 / 아이디').press('Enter');
  await row(candidates, uid).getByText('매니저 지정', { exact: true }).click();
  await expectToast(page, '매니저로 지정했습니다.');
  expect(await isManager(page)).toBe(true);
  await expect(row(managers, uid)).toBeVisible();

  // DB 매니저 지정
  const db = ((await apiGet(page, '/admin/databases/names', { page: 1, pageSize: 100 })).list as { vconnid: string; vname: string }[]).find((item) => item.vconnid === '00001')!;
  const dbManagers = async () => (((await apiGet(page, `/admin/managers/databases/${db.vconnid}`)).list ?? []) as User[]).some((item) => item.uid === uid);
  await open(page, 'admin/database-managers');
  const assign = page.getByRole('region', { name: 'DB 매니저', exact: true });
  await searchList(page, 'DB 이름', db.vname);
  await openRow(grid(page, 'DB 목록'), db.vname);
  await expect(assign.getByRole('heading', { name: `${db.vname} 매니저` })).toBeVisible();
  await transfer(assign, '매니저', uid, '추가');
  await expectToast(page, '매니저를 지정했습니다.');
  expect(await dbManagers()).toBe(true);
  await expect(row(assign.getByRole('region', { name: '이 DB 를 맡은 매니저', exact: true }), uid)).toBeVisible();
  await transfer(assign, '이 DB 를 맡은 매니저', uid, '삭제');
  await expectToast(page, '매니저 지정을 뺐습니다.');
  expect(await dbManagers()).toBe(false);

  // 매니저 권한 빼기
  await open(page, 'admin/managers');
  const managers2 = page.getByRole('region', { name: '매니저 목록', exact: true });
  await managers2.getByPlaceholder('이름 / 아이디').fill(uid);
  await managers2.getByPlaceholder('이름 / 아이디').press('Enter');
  await row(managers2, uid).getByText('권한 빼기', { exact: true }).click();
  await confirm(page, '빼기');
  await expectToast(page, '매니저 권한을 뺐습니다.');
  expect(await isManager(page)).toBe(false);
});

test('매니저 > DB 그룹(그룹 DB) · DB 그룹 & 사용자관리 · 사용자 상세(DB 차단 / 그룹에서 빼기)', async ({ page }) => {
  const findGroup = () => apiFind<{ groupId: string; groupName: string }>(page, '/manager/db-groups', (item) => item.groupName === groupName, { searchValue: groupName });
  const all = { page: 1, pageSize: 10000 };

  // 그룹을 만들고 DB 를 넣는다
  await open(page, 'manager/db-groups');
  const info = page.getByRole('region', { name: '그룹 정보', exact: true });
  await button(info, '새로 만들기').click();
  await fillForm(info, { groupName, groupDesc: '권한 흐름 테스트' });
  await button(info, '저장').click();
  await expectToast(page, '저장했습니다.');
  const group = (await findGroup())!;
  const groupDbs = async () => (((await apiGet(page, `/manager/db-groups/${group.groupId}/databases`, all)).list ?? []) as { vconnid: string }[]).map((item) => item.vconnid);
  const groupUsers = async () => (((await apiGet(page, `/manager/db-groups/${group.groupId}/users`, all)).list ?? []) as User[]).map((item) => item.uid);
  await searchList(page, '그룹 이름', groupName);
  await openRow(grid(page, 'DB 그룹 목록'), groupName);
  await expect(info.getByRole('region', { name: 'DB', exact: true })).toBeVisible();
  await transfer(info, 'DB', 'testdb', '추가');
  await expect.poll(groupDbs).toEqual(['00001']);

  // 그룹에 사용자를 넣는다
  await open(page, 'manager/db-group-users');
  const users = page.getByRole('region', { name: '그룹 사용자', exact: true }).first();
  await searchList(page, '그룹 이름', groupName);
  await openRow(grid(page, 'DB 그룹 목록'), groupName);
  await expect(users.getByRole('heading', { name: `${groupName} 사용자` })).toBeVisible();
  await transfer(users, '사용자', label, '추가');
  await expect.poll(groupUsers).toEqual([uid]);

  // 사용자 상세: 그룹과 쓸 수 있는 DB 가 보인다 → DB 차단 → 해제 → 그룹에서 빼기
  await open(page, 'manager');
  const detail = page.getByRole('region', { name: '사용자 상세', exact: true });
  await searchList(page, '이름 / 아이디', uid);
  await openRow(grid(page, '사용자 목록'), uid);
  const groups = detail.locator('div[aria-label="DB 그룹"]');
  const dbs = detail.locator('div[aria-label="사용할 수 있는 DB"]');
  await expect(row(groups, groupName)).toBeVisible();
  await expect(row(dbs, 'testdb')).toBeVisible();
  expect((await userDetail(page)).dbConnList).toEqual([expect.objectContaining({ vconnid: '00001', blockYn: 'N' })]);

  await row(dbs, 'testdb').getByText('차단', { exact: true }).last().click();
  await confirm(page, '차단');
  await expectToast(page, 'DB 사용을 막았습니다.');
  expect((await userDetail(page)).dbConnList).toEqual([expect.objectContaining({ vconnid: '00001', blockYn: 'Y' })]);
  await row(dbs, 'testdb').getByText('해제', { exact: false }).last().click();
  await expectToast(page, 'DB 차단을 풀었습니다.');
  expect((await userDetail(page)).dbConnList).toEqual([expect.objectContaining({ vconnid: '00001', blockYn: 'N' })]);

  await row(groups, groupName).getByText('빼기', { exact: true }).click();
  await confirm(page, '빼기');
  await expectToast(page, '그룹에서 뺐습니다.');
  await expect.poll(groupUsers).toEqual([]);
  expect((await userDetail(page)).dbGroup ?? []).toEqual([]);

  // 정리: 그룹 DB 를 빼고 그룹을 지운다
  await open(page, 'manager/db-groups');
  const info2 = page.getByRole('region', { name: '그룹 정보', exact: true });
  await searchList(page, '그룹 이름', groupName);
  await openRow(grid(page, 'DB 그룹 목록'), groupName);
  await transfer(info2, '그룹 DB', 'testdb', '삭제');
  await expect.poll(groupDbs).toEqual([]);
  await button(info2, '삭제').click();
  await confirm(page, '삭제');
  await expectToast(page, '삭제했습니다.');
  await expect.poll(findGroup).toBeUndefined();
});

test('매니저 > 사용자 관리: 승인 거절(정리)', async ({ page }) => {
  await open(page, 'manager');
  const list = grid(page, '사용자 목록');
  await searchList(page, '이름 / 아이디', uid);
  await expect(list.locator('.dg-row-check .dg-checkbox')).toHaveCount(1);
  await expect(row(list, uid)).toBeVisible();
  await checkRow(list, uid);
  await list.getByRole('button', { name: '거절', exact: true }).click();
  await confirm(page, '거절');
  await expectToast(page, '거절했습니다.');
  // 가입 계정을 지우는 화면은 없다. 승인을 거절한 상태(GUEST)로 테스트 서버에 남는다
  expect(await findUser(page)).toMatchObject({ acceptYn: false });
});
