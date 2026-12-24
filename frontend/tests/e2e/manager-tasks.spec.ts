import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { apiGet, button, confirm, expectToast, fillForm, open, openRow, readForm, searchList, TAG } from './support';

interface Task {
  taskId: string;
  taskName: string;
  [key: string]: unknown;
}

async function tasks(page: Page, kind: string, name: string): Promise<Task[]> {
  const list = ((await apiGet(page, `/manager/tasks/${kind}`, { page: 1, pageSize: 100, searchValue: name })).list ?? []) as Task[];
  return list.filter((item) => item.taskName.includes(name));
}

const used = (value: unknown) => value === true || value === 'Y';

/** 만든 Task 와 복사본을 화면에서 지운다 */
async function removeAll(page: Page, kind: string, name: string): Promise<void> {
  const detail = page.getByRole('region', { name: 'Task 정보', exact: true });
  for (const item of await tasks(page, kind, name)) {
    await searchList(page, '이름', item.taskName);
    await openRow(page, item.taskName);
    await expect(detail.getByRole('heading', { name: item.taskName, exact: true })).toBeVisible();
    await button(detail, '삭제').click();
    await confirm(page, '삭제');
    await expectToast(page, '삭제했습니다.');
    await expect.poll(async () => (await tasks(page, kind, name)).some((row) => row.taskId === item.taskId)).toBe(false);
  }
}

test('매니저 > SQL Task: 입력(파라미터 포함) → 저장 → 수정 → 복사 → 삭제', async ({ page }) => {
  const name = `sqltask-${TAG}`;
  const input = { taskName: name, vconnid: '00001', sql: 'select count(*) as cnt\nfrom MENU\nwhere 1 = #{one}', description: 'SQL Task 설명', useYn: false };
  await open(page, 'manager/tasks/sql');
  const detail = page.getByRole('region', { name: 'Task 정보', exact: true });
  await expect(button(detail, '새로 만들기')).toBeVisible();
  await expect(button(detail, '복사')).toHaveCount(0);
  await expect(button(detail, '삭제')).toHaveCount(0);

  await button(detail, '새로 만들기').click();
  await fillForm(detail, input);
  await button(detail, '추가').click();
  await detail.getByLabel('파라미터 1 이름').fill('one');
  await detail.getByLabel('파라미터 1 값').fill('1');
  await button(detail, '저장').click();
  await expectToast(page, '저장했습니다.');
  const [saved] = await tasks(page, 'sql', name);
  expect(saved).toMatchObject({ taskName: name, vconnid: '00001', sql: input.sql, description: input.description });
  expect(used(saved.useYn)).toBe(false);
  expect(JSON.parse(String(saved.parameter))).toEqual([{ key: 'one', value: '1' }]);

  await searchList(page, '이름', name);
  await openRow(page, name);
  await expect(button(detail, '삭제')).toBeVisible();
  await expect.poll(() => readForm(detail, Object.keys(input))).toEqual(input);
  await expect(detail.getByLabel('파라미터 1 이름')).toHaveValue('one');
  await expect(detail.getByLabel('파라미터 1 값')).toHaveValue('1');

  await fillForm(detail, { sql: 'select 1 from MENU where 1 = #{one}', description: '', useYn: true });
  await detail.getByLabel('파라미터 1 값').fill('2');
  await button(detail, '저장').click();
  await expectToast(page, '저장했습니다.');
  const [updated] = await tasks(page, 'sql', name);
  expect(updated.taskId).toBe(saved.taskId);
  expect(updated).toMatchObject({ sql: 'select 1 from MENU where 1 = #{one}' });
  expect(updated.description ?? '').toBe('');
  expect(used(updated.useYn)).toBe(true);
  expect(JSON.parse(String(updated.parameter))).toEqual([{ key: 'one', value: '2' }]);

  await searchList(page, '이름', name);
  await openRow(page, name);
  await button(detail, '복사').click();
  await confirm(page, '복사');
  await expectToast(page, '복사했습니다.');
  await expect.poll(async () => (await tasks(page, 'sql', name)).length).toBe(2);
  const copied = (await tasks(page, 'sql', name)).find((item) => item.taskId !== saved.taskId)!;
  expect(copied).toMatchObject({ vconnid: '00001', sql: updated.sql, parameter: updated.parameter });

  await removeAll(page, 'sql', name);
});

test('매니저 > 데이터 Mig Task: 입력 → 저장 → 수정 → 삭제', async ({ page }) => {
  const name = `migtask-${TAG}`;
  await open(page, 'manager/tasks/data-migration');
  const detail = page.getByRole('region', { name: 'Task 정보', exact: true });
  await button(detail, '새로 만들기').click();
  await fillForm(detail, { taskName: name, description: 'Mig 설명', useYn: true });
  await detail.locator('#task-sourceVconnid').selectOption('00001');
  await expect(detail.locator('#task-source option[value="MENU"]')).toBeAttached();
  await detail.locator('#task-source').selectOption('MENU');
  await detail.locator('#task-readType').selectOption('cursor');
  await detail.locator('#task-pageSize').fill('500');
  await detail.locator('#task-sortColumns').fill('MENU_ID, MENU_NAME');
  await detail.locator('#task-targetVconnid').selectOption('00002');
  await expect(detail.locator('#task-target option[value="MENU"]')).toBeAttached();
  await detail.locator('#task-target').selectOption('MENU');
  await detail.locator('#task-transferType').selectOption('2');
  await detail.locator('#task-commitCount').fill('250');
  await detail.locator('#task-tableRowKey').fill('MENU_ID');
  await button(detail, '저장').click();
  await expectToast(page, '저장했습니다.');
  const [saved] = await tasks(page, 'data-migration', name);
  expect(saved).toMatchObject({ taskName: name, description: 'Mig 설명', sourceVconnid: '00001', targetVconnid: '00002' });
  expect(JSON.parse(String(saved.sourceConfig))).toMatchObject({ sourceType: 'table', source: 'MENU', readType: 'cursor', pageSize: 500, sortColumns: [{ name: 'MENU_ID' }, { name: 'MENU_NAME' }] });
  expect(JSON.parse(String(saved.targetConfig))).toMatchObject({ target: 'MENU', transferType: '2', commitCount: 250, tableRowKey: [{ name: 'MENU_ID' }] });

  // 다시 열면 그대로
  await searchList(page, '이름', name);
  await openRow(page, name);
  await expect(button(detail, '삭제')).toBeVisible();
  await expect(detail.locator('#task-sourceVconnid')).toHaveValue('00001');
  await expect(detail.locator('#task-source')).toHaveValue('MENU');
  await expect(detail.locator('#task-readType')).toHaveValue('cursor');
  await expect(detail.locator('#task-pageSize')).toHaveValue('500');
  await expect(detail.locator('#task-sortColumns')).toHaveValue(/MENU_ID,\s*MENU_NAME/);
  await expect(detail.locator('#task-targetVconnid')).toHaveValue('00002');
  await expect(detail.locator('#task-target')).toHaveValue('MENU');
  await expect(detail.locator('#task-transferType')).toHaveValue('2');
  await expect(detail.locator('#task-commitCount')).toHaveValue('250');
  await expect(detail.locator('#task-tableRowKey')).toHaveValue('MENU_ID');

  // 원본을 SQL 로 바꾼다
  await detail.getByRole('radiogroup', { name: '원본 유형' }).getByLabel('SQL').check();
  await detail.locator('#task-source').fill('select * from MENU');
  await detail.locator('#task-transferType').selectOption('1');
  await detail.locator('#task-commitCount').fill('100');
  await fillForm(detail, { description: '바꾼 설명' });
  await button(detail, '저장').click();
  await expectToast(page, '저장했습니다.');
  const [updated] = await tasks(page, 'data-migration', name);
  expect(updated.taskId).toBe(saved.taskId);
  expect(updated.description).toBe('바꾼 설명');
  expect(JSON.parse(String(updated.sourceConfig))).toMatchObject({ sourceType: 'sql', source: 'select * from MENU' });
  expect(JSON.parse(String(updated.targetConfig))).toMatchObject({ target: 'MENU', transferType: '1', commitCount: 100 });

  await removeAll(page, 'data-migration', name);
});
