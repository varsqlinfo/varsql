import { expect, test } from '@playwright/test';
import { apiFind, button, confirm, expectToast, fillForm, open, openRow, readForm, TAG } from './support';

interface Word {
  wordIdx: number;
  word: string;
  wordEn?: string;
  wordAbbr?: string;
  wordDesc?: string;
}

const find = (page: Parameters<typeof apiFind>[0], word: string) => apiFind<Word>(page, '/manager/glossary', (item) => item.word === word, { searchValue: word });

test('매니저 > 용어집: 입력 → 저장 → 수정 → 삭제', async ({ page }) => {
  const input = { word: `용어-${TAG}`, wordEn: `Word ${TAG}`, wordAbbr: 'WD', wordDesc: '첫 줄\n둘째 줄 <b>&</b>' };
  await open(page, 'manager/glossary');
  const detail = page.getByRole('region', { name: '용어 정보' });

  // 새로 만들기 / 삭제는 상세 영역에 있다(삭제는 연 뒤에만)
  await expect(button(detail, '새로 만들기')).toBeVisible();
  await expect(button(detail, '삭제')).toHaveCount(0);

  await fillForm(detail, input);
  await button(detail, '저장').click();
  await expectToast(page, '저장했습니다.');
  const saved = await find(page, input.word);
  expect(saved).toMatchObject(input);

  // 목록에서 열면 입력한 값이 그대로 나온다
  await openRow(page, input.word);
  await expect(detail.getByRole('heading', { name: input.word })).toBeVisible();
  expect(await readForm(detail, Object.keys(input))).toEqual(input);

  const changed = { wordEn: `Changed ${TAG}`, wordAbbr: '', wordDesc: '바꾼 설명' };
  await fillForm(detail, changed);
  await button(detail, '저장').click();
  await expectToast(page, '저장했습니다.');
  const updated = await find(page, input.word);
  expect(updated?.wordIdx).toBe(saved?.wordIdx);
  expect(updated).toMatchObject({ word: input.word, wordEn: changed.wordEn, wordDesc: changed.wordDesc });
  expect(updated?.wordAbbr ?? '').toBe('');

  await openRow(page, input.word);
  await button(detail, '삭제').click();
  await confirm(page, '삭제');
  await expectToast(page, '삭제했습니다.');
  expect(await find(page, input.word)).toBeUndefined();
});
