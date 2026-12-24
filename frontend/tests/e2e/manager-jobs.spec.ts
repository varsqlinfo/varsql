import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { apiGet, button, confirm, expectToast, fillForm, open, openRow, readForm, searchList, TAG } from './support';

interface Job {
  jobUid: string;
  jobName: string;
  vconnid: string | null;
  jobData: string;
  jobDescription: string;
  cronExpression: string;
}

// 실제로 실행되지 않게 먼 미래로 둔다
const CRON = '0 0 3 1 1 ? 2099';
const CRON2 = '0 30 4 1 1 ? 2099';

async function findJob(page: Page, kind: string, name: string): Promise<Job | undefined> {
  const list = ((await apiGet(page, `/manager/${kind}`, { page: 1, pageSize: 100, searchValue: name })).list ?? []) as Job[];
  return list.find((item) => item.jobName === name);
}

async function save(page: Page, detail: Locator): Promise<void> {
  await button(detail, '저장').click();
  await confirm(page, '저장');
  await expectToast(page, '저장했습니다.');
}

async function reopen(page: Page, detail: Locator, name: string): Promise<void> {
  await searchList(page, '이름', name);
  await openRow(page, name);
  await expect(detail.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(button(detail, '삭제')).toBeVisible();
}

async function remove(page: Page, detail: Locator, kind: string, name: string): Promise<void> {
  await reopen(page, detail, name);
  await button(detail, '삭제').click();
  await confirm(page, '삭제');
  await expectToast(page, '삭제했습니다.');
  await expect.poll(() => findJob(page, kind, name)).toBeUndefined();
}

async function start(page: Page, path: string): Promise<Locator> {
  await open(page, path);
  const detail = page.getByRole('region', { name: '일정 정보', exact: true });
  await expect(button(detail, '새로 만들기')).toBeVisible();
  await expect(button(detail, '삭제')).toHaveCount(0);
  await button(detail, '새로 만들기').click();
  return detail;
}

test('매니저 > 데이터 백업: 입력 → 저장 → 수정 → 삭제', async ({ page }) => {
  const name = `databackup-${TAG}`;
  const input = { jobName: name, cronExpression: CRON, vconnid: '00001', charset: 'euc-kr', exportType: 'csv', jobDescription: '데이터 백업 설명' };
  const detail = await start(page, 'manager/backups/data');
  await fillForm(detail, input);
  await expect(detail.locator('#job-schema option[value="PUBLIC"]')).toBeAttached();
  await detail.locator('#job-schema').selectOption('PUBLIC');
  const source = detail.getByRole('region', { name: '고를 수 있는 항목' });
  await expect(source.getByText('MENU', { exact: true }).first()).toBeVisible();
  await button(source, '전체 추가').click();
  await save(page, detail);
  const saved = await findJob(page, 'data-backups', name);
  expect(saved).toMatchObject({ jobName: name, vconnid: '00001', cronExpression: CRON, jobDescription: input.jobDescription });
  const data = JSON.parse(saved!.jobData) as { exportItems: { name: string }[] };
  expect(data).toMatchObject({ charset: 'euc-kr', exportType: 'csv', schema: 'PUBLIC', isAllData: false });
  expect(data.exportItems.map((item) => item.name)).toContain('MENU');

  await reopen(page, detail, name);
  await expect.poll(() => readForm(detail, Object.keys(input))).toEqual(input);
  await expect(detail.locator('#job-schema')).toHaveValue('PUBLIC');
  await expect(detail.getByRole('region', { name: '백업할 테이블' }).getByText('MENU', { exact: true }).first()).toBeVisible();

  await fillForm(detail, { cronExpression: CRON2, charset: 'utf-8', exportType: 'json', jobDescription: '' });
  await detail.getByLabel('모든 테이블').check();
  await save(page, detail);
  const updated = await findJob(page, 'data-backups', name);
  expect(updated).toMatchObject({ jobUid: saved!.jobUid, cronExpression: CRON2 });
  expect(updated!.jobDescription ?? '').toBe('');
  expect(JSON.parse(updated!.jobData)).toMatchObject({ charset: 'utf-8', exportType: 'json', schema: 'PUBLIC', isAllData: true });

  await remove(page, detail, 'data-backups', name);
});

test('매니저 > DDL 백업: 입력 → 저장 → 수정 → 삭제', async ({ page }) => {
  const name = `ddlbackup-${TAG}`;
  const input = { jobName: name, cronExpression: CRON, vconnid: '00001', charset: 'utf-8', jobDescription: 'DDL 백업 설명' };
  const detail = await start(page, 'manager/backups/ddl');
  await fillForm(detail, input);
  const source = detail.getByRole('region', { name: '고를 수 있는 항목' });
  await expect(button(source, '전체 추가')).toBeEnabled();
  await button(source, '전체 추가').click();
  await save(page, detail);
  const saved = await findJob(page, 'ddl-backups', name);
  expect(saved).toMatchObject({ jobName: name, vconnid: '00001', cronExpression: CRON, jobDescription: input.jobDescription });
  const data = JSON.parse(saved!.jobData) as { charset: string; exportItems: { contentid: string }[] };
  expect(data.charset).toBe('utf-8');
  expect(data.exportItems.map((item) => item.contentid)).toContain('table');

  await reopen(page, detail, name);
  await expect.poll(() => readForm(detail, Object.keys(input))).toEqual(input);
  const count = data.exportItems.length;

  await fillForm(detail, { cronExpression: CRON2, charset: 'euc-kr', jobDescription: '바꾼 설명' });
  await save(page, detail);
  const updated = await findJob(page, 'ddl-backups', name);
  expect(updated).toMatchObject({ jobUid: saved!.jobUid, cronExpression: CRON2, jobDescription: '바꾼 설명' });
  const next = JSON.parse(updated!.jobData) as { charset: string; exportItems: unknown[] };
  expect(next.charset).toBe('euc-kr');
  expect(next.exportItems).toHaveLength(count);

  await remove(page, detail, 'ddl-backups', name);
});

test('매니저 > Task Job: 입력 → 저장 → 수정 → 삭제', async ({ page }) => {
  const name = `taskjob-${TAG}`;
  const input = { jobName: name, cronExpression: CRON, jobDescription: 'Task Job 설명' };
  const detail = await start(page, 'manager/task-jobs');
  await fillForm(detail, input);
  await detail.getByRole('radiogroup', { name: '오류가 나도 계속' }).getByLabel('N', { exact: true }).check();
  const source = detail.getByRole('region', { name: '고를 수 있는 항목' });
  await expect(button(source, '전체 추가')).toBeEnabled();
  await button(source, '전체 추가').click();
  await save(page, detail);
  const saved = await findJob(page, 'task-jobs', name);
  expect(saved).toMatchObject({ jobName: name, cronExpression: CRON, jobDescription: input.jobDescription });
  const data = JSON.parse(saved!.jobData) as { continueOnError: boolean; mappedTaskList: { taskId: string }[] };
  expect(data.continueOnError).toBe(false);
  expect(data.mappedTaskList.length).toBeGreaterThan(0);

  await reopen(page, detail, name);
  await expect.poll(() => readForm(detail, Object.keys(input))).toEqual(input);
  await expect(detail.getByRole('radiogroup', { name: '오류가 나도 계속' }).getByLabel('N', { exact: true })).toBeChecked();

  await fillForm(detail, { cronExpression: CRON2, jobDescription: '' });
  await detail.getByRole('radiogroup', { name: '오류가 나도 계속' }).getByLabel('Y', { exact: true }).check();
  await save(page, detail);
  const updated = await findJob(page, 'task-jobs', name);
  expect(updated).toMatchObject({ jobUid: saved!.jobUid, cronExpression: CRON2 });
  expect(updated!.jobDescription ?? '').toBe('');
  const next = JSON.parse(updated!.jobData) as { continueOnError: boolean; mappedTaskList: unknown[] };
  expect(next.continueOnError).toBe(true);
  expect(next.mappedTaskList).toHaveLength(data.mappedTaskList.length);

  await remove(page, detail, 'task-jobs', name);
});
