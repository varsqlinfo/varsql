import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, ResultCode } from '@/http/api-result';
import { CSRF_NAME, LOADING_MIN_MS, rawRequest, request, serializeParams, setAuthErrorHandler, setRequestObserver, toForm } from '@/http/axios';

/** 서버 대신 답하는 XMLHttpRequest. 보낸 요청은 sent 에 쌓인다 */
interface Sent {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
  /** 요청하는 순간 로딩이 떠 있었는지 */
  loaderShown: boolean;
}
const server = { sent: [] as Sent[], reply: { status: 200, body: '{}', contentType: 'application/json' }, hold: null as null | (() => void) };

class FakeXhr {
  static DONE = 4;
  readyState = 0;
  status = 0;
  statusText = '';
  responseText = '';
  response: unknown = null;
  responseType = '';
  timeout = 0;
  withCredentials = false;
  upload = {};
  onreadystatechange: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
  private current: Sent = { method: '', url: '', headers: {}, body: null, loaderShown: false };

  open(method: string, url: string) {
    this.current = { method, url, headers: {}, body: null, loaderShown: false };
  }

  setRequestHeader(name: string, value: string) {
    this.current.headers[name] = value;
  }

  getAllResponseHeaders() {
    return `content-type: ${server.reply.contentType}\r\n`;
  }

  abort() {
    this.onabort?.();
  }

  send(body: unknown) {
    this.current.body = body;
    this.current.loaderShown = document.querySelector('.daracl-cl') !== null;
    server.sent.push(this.current);
    const finish = () => {
      this.readyState = 4;
      this.status = server.reply.status;
      this.responseText = server.reply.body;
      this.response = this.responseType === 'blob' ? new Blob([server.reply.body], { type: server.reply.contentType }) : server.reply.body;
      this.onreadystatechange?.();
    };
    if (server.hold) server.hold = finish;
    else queueMicrotask(finish);
  }
}

const ok = (body: object) => JSON.stringify({ header: { resultCode: ResultCode.SUCCESS }, body });

describe('백엔드 요청(@daracl/core Ajax)', () => {
  beforeEach(() => {
    server.sent = [];
    server.reply = { status: 200, body: ok({ item: 'A' }), contentType: 'application/json' };
    server.hold = null;
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    document.cookie = `${CSRF_NAME}=tok; path=/`;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setAuthErrorHandler(null);
    setRequestObserver(null);
  });

  it('공통 헤더와 query string 을 붙이고 응답 body 를 풀어 준다', async () => {
    const result = await request({ url: '/databases/C1/objects', method: 'get', params: { objectType: 'table', refresh: undefined, schema: 'A B' } });
    expect(result.item).toBe('A');
    const sent = server.sent[0];
    expect(sent.method).toBe('GET');
    expect(sent.url).toMatch(/\/api\/databases\/C1\/objects\?objectType=table&schema=A%20B$/);
    expect(sent.headers['X-Requested-With']).toBe('XMLHttpRequest');
    expect(sent.headers[CSRF_NAME]).toBe('tok');
    // 백엔드가 쓰지 않는 Ajax 기본 헤더는 보내지 않는다
    expect(sent.headers['X-Client-Type']).toBeUndefined();
    expect(sent.loaderShown).toBe(false);
  });

  it('본문은 타입대로 보낸다: form 은 그대로, 객체는 JSON', async () => {
    await request({ url: '/a', method: 'post', data: toForm({ sql: 'select 1' }) });
    expect(server.sent[0].body).toBeInstanceOf(URLSearchParams);
    expect(server.sent[0].headers['Content-Type']).toBeUndefined();

    await request({ url: '/b', method: 'put', data: { name: '가' } });
    expect(server.sent[1].body).toBe('{"name":"가"}');
    expect(server.sent[1].headers['Content-Type']).toBe('application/json');

    const form = new FormData();
    form.append('file', new Blob(['x']), 'a.txt');
    await request({ url: '/c', method: 'post', data: form });
    expect(server.sent[2].body).toBe(form);
    expect(server.sent[2].headers['Content-Type']).toBeUndefined();
  });

  it('query string 은 null 을 빼고 배열은 key[]= 로 보낸다', () => {
    expect(serializeParams({ a: 1, b: null, c: undefined, d: ['x', 'y'], e: { k: 1 }, f: '가 나' })).toBe('a=1&d%5B%5D=x&d%5B%5D=y&e=%7B%22k%22%3A1%7D&f=%EA%B0%80%20%EB%82%98');
  });

  it('HTTP 오류로 온 ResponseResult 는 그 코드 / 메시지의 ApiError 가 되고, 인증 오류면 알린다', async () => {
    const onAuth = vi.fn();
    setAuthErrorHandler(onAuth);
    server.reply = { status: 401, body: JSON.stringify({ header: { resultCode: ResultCode.LOGIN_INVALID, resultMessage: '로그인이 필요합니다.' } }), contentType: 'application/json' };
    const error = await request({ url: '/auth/me' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).resultCode).toBe(ResultCode.LOGIN_INVALID);
    expect((error as ApiError).httpStatus).toBe(401);
    expect(onAuth).toHaveBeenCalledTimes(1);
  });

  it('성공 상태로 온 실패 응답과 JSON 이 아닌 응답도 ApiError 다', async () => {
    server.reply = { status: 200, body: JSON.stringify({ header: { resultCode: ResultCode.DATA_NOT_VALID, resultMessage: '입력 오류' }, body: { item: 'name' } }), contentType: 'application/json' };
    const invalid = await request({ url: '/x', method: 'post' }).catch((e: unknown) => e);
    expect((invalid as ApiError).resultCode).toBe(ResultCode.DATA_NOT_VALID);

    server.reply = { status: 200, body: '<html>login</html>', contentType: 'text/html' };
    const html = await request({ url: '/y' }).catch((e: unknown) => e);
    expect(html).toBeInstanceOf(ApiError);
    expect((html as ApiError).message).toBe('VarSQL API 응답이 아닙니다.');
  });

  it('loading 을 주면 요청하는 동안 작업 중 표시를 띄우고 끝나면 지운다', async () => {
    const loaderNodes = () => document.querySelectorAll('.daracl-cl').length;
    server.hold = () => undefined;
    const pending = request({ url: '/export', method: 'post', loading: '내보내는 중…' });
    await vi.waitFor(() => expect(server.sent).toHaveLength(1));
    expect(loaderNodes()).toBeGreaterThan(0);
    expect(document.body.textContent).toContain('내보내는 중…');
    server.hold();
    server.hold = null;
    await pending;
    // 금방 끝나도 잠깐은 보여 주고(LOADING_MIN_MS) 그 뒤에 지운다
    expect(document.body.textContent).toContain('내보내는 중…');
    await vi.waitFor(() => expect(document.body.textContent).not.toContain('내보내는 중…'), { timeout: LOADING_MIN_MS + 1500 });

    // 실패해도 지운다
    server.reply = { status: 500, body: 'x', contentType: 'text/plain' };
    await request({ url: '/export', method: 'post', loading: true }).catch(() => undefined);
    await vi.waitFor(() => expect(document.body.textContent).not.toContain('처리 중입니다…'), { timeout: LOADING_MIN_MS + 1500 });
  });

  it('rawRequest 는 응답을 그대로 주고(헤더 이름은 소문자), 끝난 요청을 observer 에 알린다', async () => {
    const seen: { url: string; status: number | undefined }[] = [];
    setRequestObserver(({ config, status }) => seen.push({ url: config.url, status }));
    server.reply = { status: 404, body: 'not found', contentType: 'text/plain' };
    const response = await rawRequest<Blob>({ url: '/file', method: 'get', baseURL: '', responseType: 'blob', validateStatus: () => true });
    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toBe('text/plain');
    expect(await response.data.text()).toBe('not found');
    expect(server.sent[0].url).toBe('/file');
    expect(seen).toEqual([{ url: '/file', status: 404 }]);
  });
});
