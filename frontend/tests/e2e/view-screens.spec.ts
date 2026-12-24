import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { button, grid, open, searchList } from './support';

/** 화면을 쓰는 동안 실패한 API 응답(HTTP 오류 또는 header.resultCode 가 200 이 아님)을 모은다 */
function watchApi(page: Page): string[] {
  const failed: string[] = [];
  page.on('response', (response) => {
    const url = response.url();
    if (!url.includes('/varsql/api/')) return;
    void (async () => {
      if (response.status() >= 400) {
        failed.push(`${response.status()} ${url}`);
        return;
      }
      if (!(response.headers()['content-type'] ?? '').includes('json')) return;
      const body = await response.json().catch(() => null) as { header?: { resultCode?: number; resultMessage?: string } } | null;
      const code = body?.header?.resultCode;
      if (code !== undefined && code !== 200) failed.push(`${code} ${url} ${body?.header?.resultMessage ?? ''}`);
    })();
  });
  return failed;
}

async function expectClean(page: Page, failed: string[]): Promise<void> {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCount(0);
  expect(failed).toEqual([]);
}

test('매니저 > DB 비교: DB / 스키마를 골라 비교한다', async ({ page }) => {
  const failed = watchApi(page);
  await open(page, 'manager/db-compare');
  await page.locator('#cmp-source-db').selectOption('00001');
  const sourceSchema = page.getByLabel('원천 스키마');
  await expect(sourceSchema.locator('option[value="PUBLIC"]')).toBeAttached();
  await sourceSchema.selectOption('PUBLIC');
  await page.locator('#cmp-target-db').selectOption('00002');
  const targetSchema = page.getByLabel('대상 스키마');
  await expect(targetSchema.locator('option[value="PUBLIC"]')).toBeAttached();
  await targetSchema.selectOption('PUBLIC');
  await page.getByLabel('객체 유형').selectOption('table');
  await button(page, '비교').click();
  const objects = page.getByRole('region', { name: '객체 목록', exact: true });
  await expect(objects.getByText('MENU', { exact: true }).first()).toBeVisible({ timeout: 60_000 });
  // 객체 검색에 입력하면 목록이 걸러진다
  await objects.getByLabel('객체 검색').fill('MENU');
  await objects.getByRole('button', { name: '검색', exact: true }).click();
  await expect(objects.getByText('MENU', { exact: true }).first()).toBeVisible();
  // 객체를 누르면 컬럼 / DDL 비교가 나온다
  await objects.getByText('MENU', { exact: true }).first().click();
  await expect(page.getByRole('region', { name: '비교 정보', exact: true })).toContainText('MENU_ID', { timeout: 30_000 });
  await expectClean(page, failed);
});

test('매니저 > SQL 통계 · SQL 로그 · 실행 중인 SQL: 조건을 넣어 조회한다', async ({ page }) => {
  const failed = watchApi(page);
  await open(page, 'manager/stats/sql');
  await page.locator('#stat-db').selectOption('00001');
  await page.getByLabel('시작일').fill('2026-12-01');
  await page.getByLabel('종료일').fill('2026-12-31');
  await button(page, '조회').click();
  await expect(page.getByRole('region', { name: '날짜별 실행 수', exact: true })).toBeVisible();
  await expect(page.getByLabel('시작일')).toHaveValue('2026-12-01');
  await page.getByLabel('빠른 기간').selectOption('30');
  await expectClean(page, failed);

  await open(page, 'manager/stats/logs');
  await searchList(page, 'SQL / 아이디 / IP', 'select');
  await expect(grid(page, 'SQL 로그')).toBeVisible();
  await expectClean(page, failed);

  await open(page, 'manager/stats/executing');
  await button(page, '새로 고침').click();
  await expect(grid(page, '실행 중인 SQL')).toBeVisible();
  await expectClean(page, failed);
});

test('관리자 > 에러 로그 · APP 정보 · System 정보: 조회한다', async ({ page }) => {
  const failed = watchApi(page);
  await open(page, 'admin/error-logs');
  await searchList(page, '검색어', 'Exception');
  await expect(grid(page, '오류 로그')).toBeVisible();
  await expectClean(page, failed);

  await open(page, 'admin/env/app');
  await expect(page.locator('main')).toContainText(/varsql/i);
  await expectClean(page, failed);

  await open(page, 'admin/env/system');
  await expect(grid(page, 'System 정보')).toContainText(/java/i);
  await expectClean(page, failed);
});
