import { expect, test } from '@playwright/test';
import { apiFind, runCrud, TAG } from './support';

interface Group {
  groupId: string;
  groupName: string;
  groupDesc?: string;
}

test('매니저 > DB 그룹관리: 입력 → 저장 → 수정 → 삭제', async ({ page }) => {
  const name = `그룹-${TAG}`;
  await runCrud<Group>(page, {
    path: 'manager/db-groups',
    detail: '그룹 정보',
    search: '그룹 이름',
    rowText: name,
    input: { groupName: name, groupDesc: '그룹 설명\n둘째 줄' },
    change: { groupDesc: '바꾼 설명' },
    find: (p) => apiFind<Group>(p, '/manager/db-groups', (item) => item.groupName === name, { searchValue: name }),
    check: (saved, values) => expect(saved).toMatchObject(values),
  });
});
