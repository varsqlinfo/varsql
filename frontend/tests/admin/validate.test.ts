import { describe, expect, it } from 'vitest';
import { newDatabaseForm, newDriverForm } from '@/pages/admin/apis';
import { validateDatabase } from '@/pages/admin/pages/DatabasesPage';
import { MAX_DRIVER_FILES, validateDriver } from '@/pages/admin/pages/DriversPage';

describe('validateDatabase', () => {
  it('빈 폼은 이름, 제공자, 주소를 요구한다', () => {
    const errors = validateDatabase(newDatabaseForm());
    expect(errors.vname).toBeDefined();
    expect(errors.vdriver).toBeDefined();
    expect(errors.vurl ?? errors.vserverip).toBeDefined();
  });

  it('새 연결의 비밀번호 확인이 다르면 오류, 수정에서 비밀번호를 안 바꾸면 검사하지 않는다', () => {
    const form = { ...newDatabaseForm(), vname: 'a', vdriver: 'd', urlDirectYn: 'Y' as const, vurl: 'jdbc:h2:mem:a', vpw: 'x', confirmPw: 'y' };
    expect(validateDatabase(form).confirmPw).toBeDefined();
    expect(validateDatabase({ ...form, vconnid: '00001', passwordChange: false }).confirmPw).toBeUndefined();
  });

  it('숫자 범위를 검사한다', () => {
    const form = { ...newDatabaseForm(), vname: 'a', vdriver: 'd', urlDirectYn: 'Y' as const, vurl: 'u', vport: 70000, maxActive: 5000 };
    const errors = validateDatabase(form);
    expect(errors.vport).toBeDefined();
    expect(errors.maxActive).toBeDefined();
  });
});

describe('validateDriver', () => {
  it('필수 값과 파일 수', () => {
    expect(Object.keys(validateDriver(newDriverForm(), 0)).sort()).toEqual(['dbType', 'driverClass', 'providerName']);
    const form = { ...newDriverForm(), providerName: 'p', dbType: 'H2', driverClass: 'org.h2.Driver' };
    expect(validateDriver(form, MAX_DRIVER_FILES + 1).file).toBeDefined();
    expect(validateDriver({ ...form, pathType: 'path' }, 0).driverPath).toBeDefined();
    expect(validateDriver(form, 1)).toEqual({});
  });
});
