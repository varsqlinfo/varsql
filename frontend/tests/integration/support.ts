import type { LoggedInUser, LoginResult } from '@/pages/login/apis';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ApiError } from '@/http/api-result';

/** 결과를 쌓는 폴더(run.mjs 가 만든다) */
export const OUT_DIR = process.env.VARSQL_IT_OUT ?? resolve(process.cwd(), 'tests/integration/.out');
export const RECORD_FILE = resolve(OUT_DIR, 'requests.jsonl');
export const SAMPLE_FILE = resolve(OUT_DIR, 'samples.jsonl');
export const CASE_FILE = resolve(OUT_DIR, 'cases.jsonl');
/** 테스트 계정 / 만든 데이터의 id (파일 사이에 넘긴다). 계정 값은 저장소에 넣지 않는다 */
export const STATE_FILE = process.env.VARSQL_IT_STATE ?? resolve(OUT_DIR, 'state.json');

let current = '';
export function currentApi(): string {
  return current;
}

export type State = Record<string, unknown>;
export function readState(): State {
  return existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) as State : {};
}
export function saveState(patch: State): State {
  const next = { ...readState(), ...patch };
  writeFileSync(STATE_FILE, JSON.stringify(next, null, 2));
  return next;
}

/** 응답 표본(타입 대조용)을 남긴다 */
function sample(api: string, value: unknown): void {
  let text = JSON.stringify(value === undefined ? null : value) ?? 'null';
  // 큰 목록은 앞의 3건만
  if (text.length > 20000 && Array.isArray(value)) text = JSON.stringify(value.slice(0, 3));
  if (text.length > 20000 && value && typeof value === 'object' && Array.isArray((value as { list?: unknown[] }).list)) {
    text = JSON.stringify({ ...(value as object), list: (value as { list: unknown[] }).list.slice(0, 3) });
  }
  if (text.length > 60000) text = JSON.stringify({ truncated: true, type: typeof value });
  appendFileSync(SAMPLE_FILE, `${JSON.stringify({ api })}\t${text}\n`);
}

/**
 * API 모듈을 감싼다. 감싼 함수를 부르면 어느 함수가 불렸는지 기록하고 응답 표본을 남긴다.
 * name 은 src 아래 모듈 경로(예: pages/admin/apis)
 */
export function track<T extends object>(name: string, module: T): T {
  return new Proxy(module, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver) as unknown;
      if (typeof value !== 'function' || typeof key !== 'string') return value;
      const api = `${name}#${key}`;
      return (...args: unknown[]) => {
        current = api;
        let result: unknown;
        try {
          result = (value as (...a: unknown[]) => unknown).apply(target, args);
        } catch (e) {
          current = '';
          throw e;
        }
        if (result instanceof Promise) {
          return result.then((data) => {
            sample(api, data);
            return data as unknown;
          }).finally(() => {
            current = '';
          });
        }
        current = '';
        return result;
      };
    },
  });
}

/** 클래스로 된 API(BoardApi 등)의 인스턴스를 감싼다 */
export function trackInstance<T extends object>(name: string, instance: T): T {
  return track(name, instance);
}

/** 검증 결과 한 줄(보고서용). kind: normal / validation / auth / error / crud */
export function note(api: string, kind: string, title: string, ok: boolean, detail = ''): void {
  appendFileSync(CASE_FILE, `${JSON.stringify({ api, kind, title, ok, detail })}\n`);
}

/** 실패해야 하는 호출: ApiError 를 돌려준다(성공하면 테스트 실패) */
export async function failure(run: () => Promise<unknown>): Promise<ApiError> {
  try {
    await run();
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error('오류를 기대했지만 성공했습니다');
}

/** 실패 여부와 무관하게 결과를 본다(백엔드가 실제로 어떻게 답하는지 기록할 때) */
export async function outcome<T>(run: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: ApiError }> {
  try {
    return { ok: true, value: await run() };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e };
    throw e;
  }
}

/** 테스트 데이터 이름에 붙이는 표시(실행마다 다르게) */
export function runTag(): string {
  const state = readState();
  if (typeof state.runTag === 'string') return state.runTag;
  const tag = `it${new Date().toISOString().replace(/\D/g, '').slice(2, 12)}`;
  saveState({ runTag: tag });
  return tag;
}

export interface Account {
  id: string;
  pw: string;
  name: string;
  email: string;
}

export const Q = { page: 1, pageSize: 10, searchValue: '' };
export const search = (searchValue: string, pageSize = 50) => ({ page: 1, pageSize, searchValue });

/** 상태 파일의 계정으로 로그인한다(role: admin / manager / user / guest / blocked) */
export async function loginAs(role: string): Promise<{ viewid: string; uid: string; topAuthority: string; roles: string[] }> {
  const { login, fetchMe } = await import('@/pages/login/apis');
  const account = readState()[role] as Account;
  // 로그인 전 요청으로 CSRF 쿠키를 받는다(화면도 내 정보를 먼저 읽는다)
  await fetchMe().catch(() => undefined);
  return loggedIn(await login({ uid: account.id, password: account.pw }));
}

/** 로그인 응답이 사용자 정보인지 확인한다. 테스트 서버는 추가 인증(OTP)을 끈 상태여야 한다 */
export function loggedIn(result: LoginResult): LoggedInUser {
  if ('otpStatus' in result) throw new Error(`otp required : ${result.otpStatus} (테스트 서버의 varsql.login.otp.enabled 를 끄세요)`);
  return result;
}

/** 페이지 응답의 모양(daracl Pagination) */
export function isPagination(value: unknown): boolean {
  const p = value as Record<string, unknown> | null;
  return !!p && ['page', 'pageSize', 'totalCount', 'totalPages'].every((key) => typeof p[key] === 'number');
}
