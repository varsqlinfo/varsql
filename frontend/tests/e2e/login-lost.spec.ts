import { expect, test } from '@playwright/test';
import { account } from './support';

// 로그인 직후 로그인이 풀리면(같은 주소의 다른 포트 VarSQL 이 세션 쿠키를 덮어쓴 경우) 로그인 화면에 캐시 정리를 안내한다
test.use({ storageState: { cookies: [], origins: [] } });

test('로그인 직후 로그인이 풀리면 캐시 정리를 안내하고, 정리한 뒤 다시 로그인된다', async ({ page, context }) => {
  const who = account('admin');
  const signIn = async () => {
    await page.locator('input[name="uid"]').fill(who.id);
    await page.locator('input[name="password"]').fill(who.pw);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((url) => !url.pathname.endsWith('/login'));
  };

  await page.goto('login');
  await expect(page.getByRole('button', { name: /캐시 정리|Clear cache/ })).toHaveCount(0);
  await signIn();

  // 다른 서버가 세션 쿠키를 덮어쓴 상황: 이 서버가 모르는 세션 값으로 바꾼다
  const session = (await context.cookies()).find((cookie) => cookie.name === 'VSQLJSID');
  expect(session).toBeTruthy();
  await context.addCookies([{ ...session!, value: '0000000000000000DEADBEEF00000000' }]);
  await page.goto('user/preferences');

  // 로그인 화면으로 돌아오고 안내와 버튼이 보인다
  await page.waitForURL((url) => url.pathname.endsWith('/login'));
  const clear = page.getByRole('button', { name: /캐시 정리|Clear cache/ });
  await expect(clear).toBeVisible();
  await expect(page.getByText(/로그인이 안되나요\? 캐시 정리 후 시도해주세요\.|Can't log in\? Clear the cache and try again\./)).toBeVisible();

  // 캐시 정리: 로그아웃으로 쿠키를 지우고 로그인 화면을 다시 연다
  await clear.click();
  await expect(clear).toHaveCount(0);
  await expect.poll(async () => (await context.cookies()).find((cookie) => cookie.name === 'VSQLJSID')?.value).not.toBe('0000000000000000DEADBEEF00000000');

  // 다시 로그인하면 유지된다
  await signIn();
  await page.goto('user/preferences');
  await expect(page.locator('select[name="lang"]')).toBeVisible({ timeout: 45_000 });
  await expect(page).not.toHaveURL(/\/login$/);
});
