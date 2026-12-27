import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { apiGet, button, confirm, expectToast, fillForm, open, openRow, readForm, searchList, TAG } from './support';

interface DbRow {
  vconnid: string;
  vname: string;
}

const SAVED = /저장했습니다/;

async function rows(page: Page, name: string): Promise<DbRow[]> {
  return ((await apiGet(page, '/admin/databases', { page: 1, pageSize: 100, searchValue: name })).list ?? []) as DbRow[];
}

async function detailOf(page: Page, vconnid: string): Promise<Record<string, unknown>> {
  return (await apiGet(page, `/admin/databases/${vconnid}`)).item as Record<string, unknown>;
}

const tab = (detail: Locator, label: string) => detail.locator('.df-tab-item', { hasText: label });

function expectSaved(saved: Record<string, unknown>, values: Record<string, string | number | boolean>): void {
  Object.entries(values).forEach(([name, value]) => {
    const expected = typeof value === 'boolean' ? (value ? 'Y' : 'N') : value;
    expect(String(saved[name] ?? ''), `필드 ${name}`).toBe(String(expected));
  });
}

test('관리자 > Database 관리: 탭 폼 입력 → 저장 → 수정 → 복사 → 삭제', async ({ page }) => {
  const name = `db-${TAG}`;
  const basic = { vname: name, urlDirectYn: true, vurl: `jdbc:h2:mem:${TAG};DB_CLOSE_DELAY=-1`, vid: 'sa' };
  const option = { useYn: true, onlySelectYn: true, enableConnectionPool: true, lazyloadYn: true, basetableYn: false, schemaViewYn: false, useColumnLabel: false, testWhileIdle: true, minIdle: '3', maxActive: '7', timeout: '20000', exportcount: '2000', maxSelectCount: '5000' };
  await open(page, 'admin');
  const detail = page.getByRole('region', { name: 'DB 연결 정보', exact: true });
  await expect(button(detail, '새로 만들기')).toBeVisible();
  await expect(button(detail, '복사')).toHaveCount(0);
  await expect(button(detail, '삭제')).toHaveCount(0);

  await button(detail, '새로 만들기').click();
  // 제공자를 고르면 URL 예시가 채워진다. 그 위에 직접 입력한다(화면 순서대로)
  await fillForm(detail, { vname: name });
  await detail.locator('[name="df_vdriver"]').selectOption({ index: 1 });
  const driver = await detail.locator('[name="df_vdriver"]').inputValue();
  await fillForm(detail, basic);
  // 기본 스키마 입력 칸은 없다(서버가 저장하지 않는 값. AdminDbMgmtServiceImpl: 2024.08.20 부터 접속한 스키마를 쓴다)
  await expect(detail.locator('[name="df_vdbschema"]')).toHaveCount(0);
  await fillForm(detail, { vpw: `pw-${TAG}`, confirmPw: `pw-${TAG}` });
  await tab(detail, '옵션').click();
  await fillForm(detail, option);
  // 옵션 탭에서 저장해도 두 탭의 값이 모두 저장된다
  await button(detail, '저장').click();
  await expectToast(page, SAVED);
  const created = await rows(page, name);
  expect(created).toHaveLength(1);
  const saved = await detailOf(page, created[0].vconnid);
  expectSaved(saved, { ...basic, ...option, vdriver: driver, vdbschema: '' });
  // 비밀번호는 돌려주지 않는다
  expect(JSON.stringify(saved)).not.toContain(`pw-${TAG}`);

  await searchList(page, 'DB 이름', name);
  await openRow(page, name);
  await expect(button(detail, '복사')).toBeVisible();
  await expect(button(detail, '삭제')).toBeVisible();
  await tab(detail, '기본 정보').click();
  await expect.poll(() => readForm(detail, Object.keys(basic))).toEqual(basic);
  await tab(detail, '옵션').click();
  await expect.poll(() => readForm(detail, Object.keys(option))).toEqual(option);

  const change = { useYn: false, onlySelectYn: false, lazyloadYn: false, basetableYn: true, minIdle: '1', maxActive: '4' };
  await fillForm(detail, change);
  await tab(detail, '기본 정보').click();
  await fillForm(detail, { vid: 'sa2' });
  await button(detail, '저장').click();
  await expectToast(page, SAVED);
  expectSaved(await detailOf(page, created[0].vconnid), { ...basic, ...option, ...change, vid: 'sa2', vdriver: driver });

  // 복사
  await searchList(page, 'DB 이름', name);
  await openRow(page, name);
  await button(detail, '복사').click();
  await confirm(page, '복사');
  await expectToast(page, '복사했습니다.');
  await expect.poll(async () => (await rows(page, name)).length).toBe(2);
  const copied = (await rows(page, name)).find((item) => item.vconnid !== created[0].vconnid)!;
  expectSaved(await detailOf(page, copied.vconnid), { vurl: basic.vurl, vid: 'sa2', minIdle: '1', maxActive: '4' });

  // 만든 것과 복사본을 화면에서 삭제
  for (const item of [copied, created[0]]) {
    await searchList(page, 'DB 이름', item.vname);
    await openRow(page, item.vname);
    await expect(detail.getByRole('heading', { name: item.vname, exact: true })).toBeVisible();
    await button(detail, '삭제').click();
    await confirm(page, '삭제');
    await expectToast(page, '삭제했습니다.');
    await expect.poll(async () => (await rows(page, name)).some((row) => row.vconnid === item.vconnid)).toBe(false);
  }
});
