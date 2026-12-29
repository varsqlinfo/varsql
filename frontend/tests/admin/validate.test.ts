import { describe, expect, it } from 'vitest';
import { newContentTemplateForm, newDatabaseForm, newDriverForm } from '@/pages/admin/apis';
import { OTP_EMAIL_TEMPLATE_ID, validateContentTemplate } from '@/pages/admin/pages/ContentTemplatesPage';
import { dbVersionOptions, validateDatabase } from '@/pages/admin/pages/DatabasesPage';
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

describe('validateContentTemplate', () => {
  it('ID, 이름, 본문을 요구하고 ID 글자를 검사한다', () => {
    const errors = validateContentTemplate(newContentTemplateForm());
    expect(errors.templateId).toBeDefined();
    expect(errors.templateName).toBeDefined();
    expect(errors.templateCont).toBeDefined();
    expect(validateContentTemplate({ ...newContentTemplateForm(), templateId: 'a b', templateName: 'n', templateCont: 'c' }).templateId).toBeDefined();
    expect(validateContentTemplate({ ...newContentTemplateForm(), templateId: 'mail_1-a', templateName: 'n', templateCont: 'c' })).toEqual({});
  });

  it('OTP 메일 템플릿은 본문에 코드 변수가 있어야 한다', () => {
    const form = { ...newContentTemplateForm(), templateId: OTP_EMAIL_TEMPLATE_ID, templateName: 'OTP', templateCont: '코드를 입력하세요.' };
    expect(validateContentTemplate(form).templateCont).toBeDefined();
    expect(validateContentTemplate({ ...form, templateCont: `코드 : ${'$'}{otpCode}` })).toEqual({});
  });
});

describe('dbVersionOptions', () => {
  it('제공자의 버전 목록을 그대로 돌려준다(1개 이하면 화면에서 DB 버전 칸을 숨긴다)', () => {
    expect(dbVersionOptions([], '')).toHaveLength(0);
    expect(dbVersionOptions([{ version: '11.0.0' }], '11.0.0')).toHaveLength(1);
    expect(dbVersionOptions([{ version: '10.0.0' }, { version: '11.0.0' }], '').map((item) => item.value)).toEqual(['10.0.0', '11.0.0']);
  });

  it('저장된 버전이 목록에 없으면 맨 앞에 넣어 고를 수 있게 한다', () => {
    expect(dbVersionOptions([{ version: '11.0.0' }], '9.0.0').map((item) => item.value)).toEqual(['9.0.0', '11.0.0']);
    expect(dbVersionOptions([], '9.0.0')).toHaveLength(1);
  });
});
