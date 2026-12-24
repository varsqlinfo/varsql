import { expect, test } from '@playwright/test';
import { apiFind, apiGet, runCrud, TAG } from './support';

interface Driver {
  driverProviderId: string;
  providerName: string;
  dbType: string;
  directYn?: string;
  driverClass?: string;
  pathType?: string;
  driverPath?: string;
  validationQuery?: string;
  driverDesc?: string;
}

test('관리자 > JDBC 제공자 관리: 입력 → 저장 → 수정 → 삭제', async ({ page }) => {
  const name = `드라이버-${TAG}`;
  await runCrud<Driver>(page, {
    path: 'admin/drivers',
    detail: 'JDBC 제공자 정보',
    search: '이름',
    rowText: name,
    // 드라이버 클래스 직접 입력 + 서버 경로 방식(파일을 올리지 않는다)
    input: { providerName: name, dbType: 'h2', directYn: true, driverClass: 'org.h2.Driver', pathType: 'path', driverPath: 'C:/e2e/driver/a.jar;C:/e2e/driver/b.jar', validationQuery: 'select 1', driverDesc: '드라이버 설명\n둘째 줄' },
    change: { driverClass: 'org.h2.jdbcx.JdbcDataSource', driverPath: 'C:/e2e/driver/c.jar', validationQuery: 'select 2', driverDesc: '' },
    find: async (p) => {
      const row = await apiFind<Driver>(p, '/admin/drivers', (item) => item.providerName === name, { searchValue: name });
      // 목록에는 일부 값만 있어 상세로 다시 읽는다
      return row ? (await apiGet(p, `/admin/drivers/${row.driverProviderId}`)).item as Driver : undefined;
    },
    check: (saved, values) => {
      expect(saved.providerName).toBe(values.providerName);
      expect(saved.dbType).toBe(values.dbType);
      expect(saved.directYn).toBe('Y');
      expect(saved.driverClass).toBe(values.driverClass);
      expect(saved.pathType).toBe(values.pathType);
      expect(saved.driverPath).toBe(values.driverPath);
      expect(saved.validationQuery ?? '').toBe(values.validationQuery);
      // 파일과 함께 multipart 로 보내므로 줄바꿈이 CRLF 로 저장된다
      expect((saved.driverDesc ?? '').replace(/\r\n/g, '\n')).toBe(values.driverDesc);
    },
  });
});
