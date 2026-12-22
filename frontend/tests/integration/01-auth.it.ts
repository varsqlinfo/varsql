import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ResultCode } from '@/http/api-result';
import { CSRF_NAME, getCsrfToken, rawRequest } from '@/http/axios';
import * as joinApis from '@/pages/join/apis';
import * as loginApis from '@/pages/login/apis';
import * as passwordApis from '@/pages/password/apis';
import { failure, note, outcome, readState, saveState, track } from './support';

const loginApi = track('pages/login/apis', loginApis);
const joinApi = track('pages/join/apis', joinApis);
const passwordApi = track('pages/password/apis', passwordApis);

interface Account { id: string; pw: string; name: string; email: string }

/** 테스트 계정(없으면 만들 값을 정한다). 값은 상태 파일에만 둔다 */
function accounts(): Record<string, Account> {
  const state = readState();
  const make = (id: string, name: string): Account => ({ id, pw: `U${randomBytes(6).toString('hex')}7k`, name, email: `${id}@varsql.test` });
  const next = {
    manager: (state.manager as Account) ?? make('itmanager', '연동테스트 매니저'),
    user: (state.user as Account) ?? make('ituser', '연동테스트 사용자'),
    guest: (state.guest as Account) ?? make('itguest', '연동테스트 게스트'),
    blocked: (state.blocked as Account) ?? make('itblocked', '연동테스트 차단'),
  };
  saveState(next);
  return next;
}

describe('인증 / 가입 / 비밀번호', () => {
  it('로그인 전: 내 정보는 401, CSRF 쿠키가 내려온다', async () => {
    const error = await failure(() => loginApi.fetchMe());
    expect(error.isAuthError).toBe(true);
    // 백엔드는 API 오류를 HTTP 200 + header.resultCode 로 준다(로그인 처리 /login_check 만 HTTP 401)
    expect(error.resultCode).toBe(ResultCode.LOGIN_INVALID);
    note('pages/login/apis#fetchMe', 'auth', '로그인 없이 /auth/me → resultCode 401', true, `http ${error.httpStatus}, resultCode ${error.resultCode}`);
    expect(getCsrfToken()).toBeTruthy();
  });

  it('로그인 실패: 틀린 비밀번호 / 없는 계정 / 빈 값', async () => {
    const admin = readState().admin as Account;
    const wrong = await failure(() => loginApi.login({ uid: admin.id, password: 'wrong-password-1' }));
    expect(wrong.httpStatus).toBe(401);
    note('pages/login/apis#login', 'auth', '틀린 비밀번호 → 401', true, `resultCode ${wrong.resultCode}, messageCode ${wrong.header.messageCode ?? ''}`);
    const unknown = await failure(() => loginApi.login({ uid: 'no_such_user_zz', password: 'x1x1x1' }));
    expect(unknown.httpStatus).toBe(401);
    note('pages/login/apis#login', 'auth', '없는 계정 → 401', true, `resultCode ${unknown.resultCode}`);
    const empty = await failure(() => loginApi.login({ uid: '', password: '' }));
    expect(empty.httpStatus).toBe(401);
    note('pages/login/apis#login', 'validation', '빈 아이디 / 비밀번호 → 401', true, `resultCode ${empty.resultCode}`);
  });

  it('가입: 아이디 / 이메일 중복 확인, 가입, 중복 가입, 검증 오류', async () => {
    const list = accounts();
    for (const account of Object.values(list)) {
      const count = await joinApi.countUid(account.id);
      if (count === 0) {
        expect(await joinApi.countEmail(account.email)).toBe(0);
        await joinApi.join({ uid: account.id, uname: account.name, uemail: account.email, orgNm: '연동테스트', upw: account.pw, confirmUpw: account.pw });
      }
      expect(await joinApi.countUid(account.id)).toBe(1);
      expect(await joinApi.countEmail(account.email)).toBeGreaterThanOrEqual(1);
    }
    note('pages/join/apis#join', 'crud', '가입 후 아이디 / 이메일 중복 수가 1', true, Object.values(list).map((item) => item.id).join(', '));

    const dup = await failure(() => joinApi.join({ uid: list.user.id, uname: 'x', uemail: 'other@varsql.test', upw: 'Abc12345x', confirmUpw: 'Abc12345x' }));
    expect(dup.resultCode).toBe(ResultCode.DUPLICATES);
    note('pages/join/apis#join', 'error', '같은 아이디로 가입 → 409', true, `http ${dup.httpStatus}, body.item ${JSON.stringify(dup.body?.item)}`);

    const dupEmail = await outcome(() => joinApi.join({ uid: `itdm${Date.now()}`, uname: 'x', uemail: list.user.email, upw: 'Abc12345x', confirmUpw: 'Abc12345x' }));
    note('pages/join/apis#join', 'error', '같은 이메일로 가입', !dupEmail.ok && dupEmail.error.resultCode === ResultCode.DUPLICATES, dupEmail.ok ? '성공함(중복 허용)' : `resultCode ${dupEmail.error.resultCode}, item ${JSON.stringify(dupEmail.error.body?.item)}`);

    const missing = await failure(() => joinApi.join({ uid: '', uname: '', uemail: '', upw: '', confirmUpw: '' }));
    expect(missing.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    note('pages/join/apis#join', 'validation', '필수 값 누락 → 422', true, `http ${missing.httpStatus}, item ${JSON.stringify(missing.body?.item)}`);

    const mismatch = await outcome(() => joinApi.join({ uid: 'itmismatch', uname: 'x', uemail: 'itmismatch@varsql.test', upw: 'Abc12345x', confirmUpw: 'Different9y' }));
    note('pages/join/apis#join', 'validation', '비밀번호 확인 불일치', !mismatch.ok, mismatch.ok ? '성공함(서버가 확인 값을 보지 않음)' : `resultCode ${mismatch.error.resultCode}, item ${JSON.stringify(mismatch.error.body?.item)}`);

    const long = await failure(() => joinApi.join({ uid: 'x'.repeat(300), uname: 'x', uemail: 'itlong@varsql.test', upw: 'Abc12345x', confirmUpw: 'Abc12345x' }));
    expect(long.resultCode).toBe(ResultCode.DATA_NOT_VALID);
    note('pages/join/apis#join', 'validation', '아이디 300자 → 422', true, `item ${JSON.stringify(long.body?.item)}`);

    const badMail = await outcome(() => joinApi.join({ uid: 'itbadmail', uname: 'x', uemail: 'not-an-email', upw: 'Abc12345x', confirmUpw: 'Abc12345x' }));
    note('pages/join/apis#join', 'validation', '이메일 형식 오류', !badMail.ok, badMail.ok ? '성공함(서버가 형식을 보지 않음)' : `resultCode ${badMail.error.resultCode}, item ${JSON.stringify(badMail.error.body?.item)}`);
  });

  it('비밀번호 찾기: 방식, 틀린 정보, 틀린 토큰', async () => {
    const mode = await passwordApi.fetchResetMode();
    expect(['EMAIL', 'MANAGER']).toContain(mode);
    const mail = await outcome(() => passwordApi.sendResetMail('no_such_user_zz', 'none@varsql.test'));
    note('pages/password/apis#sendResetMail', 'error', '없는 아이디 / 이메일', !mail.ok && mail.error.resultCode === ResultCode.NOT_FOUND, mail.ok ? '성공함' : `resultCode ${mail.error.resultCode}, http ${mail.error.httpStatus}`);
    expect(await passwordApi.checkResetToken('invalid-token')).toBe(false);
    const reset = await outcome(() => passwordApi.resetPassword('invalid-token', 'Abc12345x', 'Abc12345x'));
    note('pages/password/apis#resetPassword', 'error', '틀린 토큰으로 재설정', reset.ok ? reset.value === 'token' : true, reset.ok ? `item ${reset.value}` : `resultCode ${reset.error.resultCode}`);
    const pwMismatch = await outcome(() => passwordApi.resetPassword('invalid-token', 'Abc12345x', 'Zzz98765y'));
    note('pages/password/apis#resetPassword', 'validation', '확인 비밀번호 불일치', pwMismatch.ok ? pwMismatch.value !== 'success' : true, pwMismatch.ok ? `item ${pwMismatch.value}` : `resultCode ${pwMismatch.error.resultCode}`);
  });

  it('승인 전 계정(GUEST)도 로그인은 된다. 관리자 로그인 → 내 정보 → 로그아웃 → 401', async () => {
    const state = readState();
    const guest = state.guest as Account;
    const guestUser = await loginApi.login({ uid: guest.id, password: guest.pw });
    expect(guestUser.uid).toBe(guest.id);
    expect(guestUser.topAuthority).toBe('GUEST');
    await loginApi.logout();
    // 로그아웃하면 CSRF 쿠키가 바뀐다. 화면도 로그인 화면에서 내 정보를 먼저 읽어 새 토큰을 받는다
    expect((await failure(() => loginApi.fetchMe())).resultCode).toBe(ResultCode.LOGIN_INVALID);

    const admin = state.admin as Account;
    const user = await loginApi.login({ uid: admin.id, password: admin.pw });
    expect(user).toMatchObject({ uid: admin.id, topAuthority: 'ADMIN' });
    expect(user.roles).toContain('ADMIN');
    expect(typeof user.viewid).toBe('string');
    const me = await loginApi.fetchMe();
    expect(me.viewid).toBe(user.viewid);
    saveState({ adminViewid: user.viewid });
    note('pages/login/apis#login', 'auth', '로그인 → 세션 쿠키 → /auth/me 가 같은 사용자', true, `roles ${user.roles.join(',')}`);

    await loginApi.logout();
    const after = await failure(() => loginApi.fetchMe());
    expect(after.resultCode).toBe(ResultCode.LOGIN_INVALID);
    note('pages/login/apis#logout', 'auth', '로그아웃 후 /auth/me → resultCode 401', true);
  });

  it('CSRF 토큰 없이 바꾸는 요청은 거절된다', async () => {
    const response = await rawRequest.request({
      baseURL: import.meta.env.VITE_BASE_URL,
      url: '/join',
      method: 'post',
      data: new URLSearchParams({ uid: 'itcsrf' }),
      validateStatus: () => true,
      transformRequest: [(data: unknown, headers) => {
        headers.delete(CSRF_NAME);
        return data;
      }],
    });
    const code = (response.data as { header?: { resultCode?: number } }).header?.resultCode;
    note('http/axios#csrf', 'auth', 'CSRF 헤더 없는 POST 는 처리되지 않는다', code !== ResultCode.SUCCESS, `http ${response.status}, resultCode ${code}`);
    expect(code).not.toBe(ResultCode.SUCCESS);
    expect(await joinApi.countUid('itcsrf')).toBe(0);
  });
});
