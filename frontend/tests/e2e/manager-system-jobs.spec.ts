import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { apiGet, button, confirm, expectToast, fillForm, open, openRow, readForm } from './support';

interface Job {
  jobUid: string;
  jobName: string;
  jobDescription: string | null;
  cronExpression: string;
}

const JOB_UID = 'varsql_backup_file_delete_job';
const JOB_NAME = 'backupFileDeleteJob';
// 실제로 실행되지 않게 먼 미래로 둔다
const CRON = '0 30 4 1 1 ? 2099';

async function systemJob(page: Page): Promise<Job | undefined> {
  const list = ((await apiGet(page, '/manager/system-jobs', { page: 1, pageSize: 100 })).list ?? []) as Job[];
  return list.find((item) => item.jobUid === JOB_UID);
}

test('매니저 > System Job: 시스템이 등록한 일정의 주기를 고친다(만들기 · 삭제는 없다)', async ({ page }) => {
  await open(page, 'manager/system-jobs');
  const detail = page.getByRole('region', { name: '일정 정보' });
  const before = await systemJob(page);
  expect(before, '서버가 뜰 때 등록돼 있어야 한다').toBeTruthy();

  // 고르기 전에는 저장할 수 없고, 만들기 · 삭제 버튼이 없다
  await expect(button(detail, '새로 만들기')).toHaveCount(0);
  await openRow(page, JOB_NAME);
  await expect(detail.getByRole('heading', { name: JOB_NAME, exact: true })).toBeVisible();
  await expect(button(detail, '삭제')).toHaveCount(0);
  await expect(detail.locator('[name="df_jobName"]')).toHaveCount(0);
  expect((await readForm(detail, ['cronExpression'])).cronExpression).toBe(before!.cronExpression);

  try {
    await fillForm(detail, { cronExpression: CRON, jobDescription: 'e2e system job' });
    await button(detail, '저장').click();
    await confirm(page, '저장');
    await expectToast(page, '저장했습니다.');
    await expect.poll(async () => (await systemJob(page))?.cronExpression).toBe(CRON);
    expect((await systemJob(page))?.jobName).toBe(JOB_NAME);

    // 다시 열어도 바꾼 값이다
    await open(page, 'manager/system-jobs');
    await openRow(page, JOB_NAME);
    expect(await readForm(detail, ['cronExpression', 'jobDescription'])).toEqual({ cronExpression: CRON, jobDescription: 'e2e system job' });

    // 잘못된 주기는 저장되지 않는다(화면이 먼저 막아 확인 창이 뜨지 않는다)
    await fillForm(detail, { cronExpression: 'not a cron' });
    await button(detail, '저장').click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    expect((await systemJob(page))?.cronExpression).toBe(CRON);
  } finally {
    // 원래 값으로 돌린다
    await open(page, 'manager/system-jobs');
    await openRow(page, JOB_NAME);
    await fillForm(detail, { cronExpression: before!.cronExpression, jobDescription: before!.jobDescription ?? '' });
    await button(detail, '저장').click();
    await confirm(page, '저장');
    await expectToast(page, '저장했습니다.');
    await expect.poll(async () => (await systemJob(page))?.cronExpression).toBe(before!.cronExpression);
  }
});
