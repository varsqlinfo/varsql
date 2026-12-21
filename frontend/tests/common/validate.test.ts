import { describe, expect, it } from 'vitest';
import { differentFromId, email, firstError, identical, lengthBetween, minLength, numberAndChar, required } from '@/common/utils/validate';

describe('입력 검사 규칙', () => {
  it('각 규칙', () => {
    expect(required('  ')).toBe('필수 입력사항입니다.');
    expect(required('a')).toBeUndefined();
    expect(lengthBetween('ab', 3, 5)).toBe('3~5자로 입력하세요.');
    expect(minLength('abc', 4)).toBe('4자 이상 입력하세요.');
    expect(email('a@b')).toBe('이메일이 유효하지 않습니다.');
    expect(email('a@b.io')).toBeUndefined();
    expect(identical('a', 'b')).toBe('비밀번호가 같아야 합니다.');
    expect(differentFromId('user', ' user ')).toBe('아이디와 달라야 합니다.');
    expect(numberAndChar('1234')).toBe('숫자와 문자를 함께 입력하세요.');
    expect(numberAndChar('ab12')).toBeUndefined();
  });

  it('처음 나온 오류만', () => {
    expect(firstError(undefined, 'a', 'b')).toBe('a');
    expect(firstError(undefined)).toBeUndefined();
  });
});
