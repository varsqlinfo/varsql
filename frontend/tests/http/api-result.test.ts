import { describe, expect, it } from 'vitest';
import { ApiError, ResultCode, unwrapApiResult } from '@/http/api-result';

describe('unwrapApiResult', () => {
  it('성공 응답은 body 를 돌려준다(단건 / 목록)', () => {
    expect(unwrapApiResult({ header: { resultCode: 200 }, body: { item: { a: 1 } } }).item).toEqual({ a: 1 });

    const list = unwrapApiResult({ header: { resultCode: 200 }, body: { list: [1, 2], pagination: { totalCount: 2 } } });
    expect(list.list).toEqual([1, 2]);
    expect(list.pagination).toEqual({ totalCount: 2 });
  });

  it('본문 없는 성공도 처리한다', () => {
    const result = unwrapApiResult({ header: { resultCode: 200 } });
    expect(result.item).toBeUndefined();
    expect(result.list).toBeNull();
  });

  it('실패 응답은 messageCode 문구로 ApiError 를 던진다', () => {
    try {
      unwrapApiResult({ header: { resultCode: 401, messageCode: 'msg.login.fail', resultMessage: 'fail' } }, 401);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      const error = e as ApiError;
      expect(error.resultCode).toBe(ResultCode.LOGIN_INVALID);
      expect(error.isAuthError).toBe(true);
      expect(error.message).toBe('아이디 또는 비밀번호가 올바르지 않습니다.');
    }
  });

  it('messageCode 문구가 없으면 resultMessage 를 쓰고 body(오류 줄)를 남긴다', () => {
    try {
      unwrapApiResult({ header: { resultCode: 10000, resultMessage: 'Table not found' }, body: { metadata: { errorLine: 3 } } });
      expect.unreachable();
    } catch (e) {
      const error = e as ApiError;
      expect(error.message).toBe('Table not found');
      expect(error.isAuthError).toBe(false);
      expect(error.body?.metadata?.errorLine).toBe(3);
    }
  });

  it('ResponseResult 가 아니면 오류', () => {
    expect(() => unwrapApiResult('<html>')).toThrow(ApiError);
  });
});
