import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { apiGet, button, confirm, expectToast, fillForm, open, openRow, readForm, searchList, TAG } from './support';

interface Prompt {
  promptId: string;
  promptName: string;
  description?: string;
  promptType: string;
  useYn: boolean;
  providerId?: string | null;
  currentVersion: number;
  publishedVersion: number;
  contents?: Record<string, string>;
}

async function prompts(page: Page, name: string): Promise<Prompt[]> {
  const list = ((await apiGet(page, '/admin/ai/prompts', { searchValue: name })).list ?? []) as Prompt[];
  return list.filter((item) => item.promptName.includes(name));
}

async function promptDetail(page: Page, promptId: string): Promise<Prompt> {
  return (await apiGet(page, `/admin/ai/prompts/${promptId}`)).item as Prompt;
}

/** Monaco 편집기에 직접 입력한다(전체 선택 후 바꿔 넣기) */
async function typeContent(page: Page, detail: Locator, text: string): Promise<void> {
  const editor = detail.locator('.monaco-editor').first();
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(text);
}

test('관리자 > AI 프롬프트 관리: 입력(언어별 내용) → 저장 → 수정 → 게시 → 복사 → 삭제', async ({ page }) => {
  const name = `프롬프트-${TAG}`;
  const input = { promptType: 'insert', promptName: name, useYn: 'N', providerId: 'aiProviderOpenai', description: '프롬프트 설명' };
  const ko = `# 규칙 ${TAG}\n- INSERT 는 컬럼 이름을 모두 적는다.`;
  const en = `# Rule ${TAG}\n- Always list column names.`;
  await open(page, 'admin/ai/prompts');
  const detail = page.getByRole('region', { name: 'AI 프롬프트 정보', exact: true });
  await expect(button(detail, '새로 만들기')).toBeVisible();
  await expect(button(detail, '복사')).toHaveCount(0);
  await expect(button(detail, '삭제')).toHaveCount(0);

  await button(detail, '새로 만들기').click();
  await fillForm(detail, input);
  const languages = detail.getByRole('tablist', { name: '언어' });
  await typeContent(page, detail, ko);
  await languages.getByRole('tab', { name: /English/ }).click();
  await typeContent(page, detail, en);
  await button(detail, '저장').click();
  await expectToast(page, '저장했습니다.');
  const [row] = await prompts(page, name);
  const saved = await promptDetail(page, row.promptId);
  expect(saved).toMatchObject({ promptName: name, promptType: 'insert', useYn: false, providerId: 'aiProviderOpenai', description: input.description, currentVersion: 1, publishedVersion: 0 });
  // 서버는 내용 끝에 줄바꿈을 하나 붙여 저장한다
  expect(saved.contents?.ko?.trimEnd()).toBe(ko);
  expect(saved.contents?.en?.trimEnd()).toBe(en);
  expect(saved.contents?.ja ?? '').toBe('');

  // 다시 열면 그대로(종류는 수정에서 바꿀 수 없다)
  await searchList(page, '이름, 설명', name);
  await openRow(page, name);
  await expect(button(detail, '삭제')).toBeVisible();
  await expect.poll(() => readForm(detail, Object.keys(input))).toEqual(input);
  // 언어 탭은 직전에 고른 언어에 머문다
  await languages.getByRole('tab', { name: /한국어/ }).click();
  await expect(detail.locator('.monaco-editor .view-lines').first()).toContainText(`규칙 ${TAG}`);
  await languages.getByRole('tab', { name: /English/ }).click();
  await expect(detail.locator('.monaco-editor .view-lines').first()).toContainText(`Rule ${TAG}`);

  // 내용을 고쳐 저장 후 게시 → 새 버전이 쌓이고 게시된다
  const en2 = `${en}\n- Second rule.`;
  await typeContent(page, detail, en2);
  await fillForm(detail, { useYn: 'Y', description: '바꾼 설명' });
  await button(detail, '저장 후 게시').click();
  await confirm(page, '게시');
  await expectToast(page, '저장하고 게시했습니다.');
  const updated = await promptDetail(page, row.promptId);
  expect(updated).toMatchObject({ useYn: true, description: '바꾼 설명', currentVersion: 2, publishedVersion: 2 });
  expect(updated.contents?.en?.trimEnd()).toBe(en2);
  expect(updated.contents?.ko?.trimEnd()).toBe(ko);

  // 복사: 새 프롬프트 폼이 채워지고, 저장해야 등록된다
  await button(detail, '복사').click();
  // 복사 알림을 먼저 확인해 둔다. 그러지 않으면 저장이 조금 늦을 때 이 알림을 저장 알림으로 보고 실패한다(CUBRID 서버에서 매번 발생)
  await expectToast(page, '복사했습니다.');
  await expect(button(detail, '삭제')).toHaveCount(0);
  const copyName = await detail.locator('[name="df_promptName"]').inputValue();
  expect(copyName).not.toBe(name);
  expect(copyName).toContain(name);
  await button(detail, '저장').click();
  await expectToast(page, '저장했습니다.');
  await expect.poll(async () => (await prompts(page, name)).length).toBe(2);
  const copied = (await prompts(page, name)).find((item) => item.promptId !== row.promptId)!;
  const copiedDetail = await promptDetail(page, copied.promptId);
  expect(copiedDetail).toMatchObject({ promptName: copyName, promptType: 'insert', useYn: false, providerId: 'aiProviderOpenai' });
  expect(copiedDetail.contents?.ko?.trimEnd()).toBe(ko);
  expect(copiedDetail.contents?.en?.trimEnd()).toBe(en2);

  for (const item of [copiedDetail, updated]) {
    await searchList(page, '이름, 설명', item.promptName);
    await openRow(page, item.promptName);
    await expect(detail.getByRole('heading', { name: item.promptName, exact: true })).toBeVisible();
    await button(detail, '삭제').click();
    await confirm(page, '삭제');
    await expectToast(page, '삭제했습니다.');
    await expect.poll(async () => (await prompts(page, name)).some((p) => p.promptId === item.promptId)).toBe(false);
  }
});
