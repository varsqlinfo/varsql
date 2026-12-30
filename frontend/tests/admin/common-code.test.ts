import type { CommonCode } from '@/pages/admin/codeApis';
import { describe, expect, it } from 'vitest';
import { childCodes, codePath, newCommonCodeForm, ROOT_CODE_ID, toCommonCodeForm } from '@/pages/admin/codeApis';
import { codeLabel, fromValues, validateCommonCode } from '@/pages/admin/pages/CodesPage';

function code(codeId: string, grpCodeId: string, value: string, sortOrder: number, extra: Partial<CommonCode> = {}): CommonCode {
  return { codeId, grpCodeId, code: value, codeName: null, codeKey: `key.${codeId}`, sortOrder, codeDesc: null, useYn: 'Y', systemYn: 'N', ...extra };
}

const CODES: CommonCode[] = [
  code('g1', ROOT_CODE_ID, 'GRP1', 2, { codeName: '그룹 1' }),
  code('g2', ROOT_CODE_ID, 'GRP2', 1),
  code('a', 'g1', 'A', 2),
  code('b', 'g1', 'B', 1),
  code('a1', 'a', 'A1', 1),
];

describe('공통코드 목록', () => {
  it('바로 아래 코드를 순서대로 돌려준다', () => {
    expect(childCodes(CODES, ROOT_CODE_ID).map((item) => item.codeId)).toEqual(['g2', 'g1']);
    expect(childCodes(CODES, 'g1').map((item) => item.codeId)).toEqual(['b', 'a']);
    expect(childCodes(CODES, 'a1')).toEqual([]);
  });

  it('순서가 같으면 코드 순', () => {
    const same = [code('x', ROOT_CODE_ID, 'B', 1), code('y', ROOT_CODE_ID, 'A', 1)];
    expect(childCodes(same, ROOT_CODE_ID).map((item) => item.code)).toEqual(['A', 'B']);
  });

  it('최상위부터 그 코드까지의 경로', () => {
    expect(codePath(CODES, 'a1').map((item) => item.codeId)).toEqual(['g1', 'a', 'a1']);
    expect(codePath(CODES, ROOT_CODE_ID)).toEqual([]);
    expect(codePath(CODES, 'none')).toEqual([]);
  });

  it('상위 코드가 서로를 가리켜도 끝난다', () => {
    const loop = [code('p', 'q', 'P', 1), code('q', 'p', 'Q', 1)];
    expect(codePath(loop, 'p').map((item) => item.codeId)).toEqual(['q', 'p']);
  });

  it('이름이 있으면 이름 [코드], 없으면 코드', () => {
    expect(codeLabel(CODES[0])).toBe('그룹 1 [GRP1]');
    expect(codeLabel(CODES[1])).toBe('GRP2');
  });

  it('코드를 입력 값으로 바꾼다(빈 값은 빈 글자)', () => {
    const form = toCommonCodeForm(code('z', ROOT_CODE_ID, 'Z', 1, { dataShort1: 's', useYn: 'N' }));
    expect(form).toMatchObject({ code: 'Z', codeName: '', codeDesc: '', useYn: 'N', dataShort1: 's', dataLong3: '' });
  });
});

describe('validateCommonCode', () => {
  const form = { ...newCommonCodeForm(), code: 'NEW', codeKey: 'key.new' };

  it('입력 폼에 없는 예비 값은 고치는 코드의 값을 그대로 넘긴다', () => {
    const base = toCommonCodeForm(code('z', ROOT_CODE_ID, 'Z', 1, { dataShort1: 's', dataLong3: 'l' }));
    expect(fromValues({ code: ' Z2 ', codeName: '이름', codeKey: '', codeDesc: '', useYn: 'N' }, base)).toMatchObject({ code: 'Z2', codeName: '이름', useYn: 'N', dataShort1: 's', dataLong3: 'l' });
    expect(fromValues({ code: 'N' })).toMatchObject({ code: 'N', useYn: 'Y', dataShort1: '', dataLong3: '' });
  });

  it('코드를 요구한다. 코드 식별명은 비워도 된다(서버가 코드 ID 를 넣는다)', () => {
    expect(Object.keys(validateCommonCode(newCommonCodeForm(), CODES, { parentId: ROOT_CODE_ID }))).toEqual(['code']);
    expect(validateCommonCode({ ...form, codeKey: ' ' }, CODES, { parentId: ROOT_CODE_ID })).toEqual({});
    expect(validateCommonCode(form, CODES, { parentId: ROOT_CODE_ID })).toEqual({});
  });

  it('길이를 검사한다', () => {
    const errors = validateCommonCode({ ...form, code: 'x'.repeat(65), codeKey: 'k'.repeat(33), codeName: 'n'.repeat(256), dataShort2: 's'.repeat(51), dataLong1: 'l'.repeat(2001) }, CODES, { parentId: ROOT_CODE_ID });
    expect(Object.keys(errors).sort()).toEqual(['code', 'codeKey', 'codeName', 'dataLong1', 'dataShort2']);
    expect(validateCommonCode({ ...form, dataShort2: 's'.repeat(50), dataMid1: 'm'.repeat(255) }, CODES, { parentId: ROOT_CODE_ID })).toEqual({});
  });

  it('코드는 같은 상위 코드 안에서만 겹치지 않으면 된다', () => {
    expect(validateCommonCode({ ...form, code: 'A' }, CODES, { parentId: 'g1' }).code).toBeDefined();
    expect(validateCommonCode({ ...form, code: 'A' }, CODES, { parentId: 'g2' })).toEqual({});
  });

  it('코드 식별명은 전체에서 겹치지 않아야 한다', () => {
    expect(validateCommonCode({ ...form, codeKey: 'key.a1' }, CODES, { parentId: 'g2' }).codeKey).toBeDefined();
  });

  it('고칠 때 자기 자신과는 겹치지 않는다', () => {
    expect(validateCommonCode({ ...form, code: 'A', codeKey: 'key.a' }, CODES, { codeId: 'a', parentId: 'g1' })).toEqual({});
    expect(validateCommonCode({ ...form, code: 'B', codeKey: 'key.a' }, CODES, { codeId: 'a', parentId: 'g1' }).code).toBeDefined();
  });
});
