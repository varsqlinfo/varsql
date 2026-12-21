import { describe, expect, it } from 'vitest';
import { CSRF_NAME, getCommonHeaders, getCsrfToken, toForm } from '@/http/axios';

describe('axios 공통 처리', () => {
  it('CSRF 쿠키가 있으면 같은 이름의 헤더로 보낸다', () => {
    expect(getCsrfToken()).toBeUndefined();
    // 화면 언어도 함께 보낸다(서버 메시지 언어)
    expect(getCommonHeaders()).toEqual({ 'X-Requested-With': 'XMLHttpRequest', 'Accept-Language': 'ko' });

    document.cookie = `${CSRF_NAME}=${encodeURIComponent('abc/123')}; path=/`;
    expect(getCsrfToken()).toBe('abc/123');
    expect(getCommonHeaders()[CSRF_NAME]).toBe('abc/123');
  });

  it('form 파라미터는 null / undefined 를 빼고 객체는 JSON 으로 보낸다', () => {
    const form = toForm({ sql: 'select 1', limit: 100, schema: undefined, empty: null, param: { a: 1 }, requid$$: 'x' });
    expect(form.toString()).toBe('sql=select+1&limit=100&param=%7B%22a%22%3A1%7D&requid%24%24=x');
  });
});
