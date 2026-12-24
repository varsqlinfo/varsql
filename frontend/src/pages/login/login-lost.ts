/*
 * 로그인 직후 로그인이 풀리는 경우 알아채기.
 * 같은 호스트의 다른 포트에 떠 있는 VarSQL 이 세션 쿠키를 덮어쓰면(쿠키는 포트를 구분하지 않는다)
 * 로그인에 성공한 바로 뒤 요청이 401 로 돌아온다. 그때 로그인 화면에 "캐시 정리" 안내를 보인다.
 */

const LOGIN_AT_KEY = 'varsql.loginAt';
const LOGIN_LOST_KEY = 'varsql.loginLost';

/** 로그인 성공 뒤 이 시간(ms) 안에 인증 오류가 오면 "로그인이 유지되지 않는다"고 본다 */
export const LOGIN_LOST_WINDOW = 15_000;

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** 로그인 성공 시각을 남긴다 */
export function markLoginSuccess(): void {
  storage()?.setItem(LOGIN_AT_KEY, String(Date.now()));
}

/** 사용자가 직접 로그아웃하면 그 뒤의 인증 오류는 정상이다 */
export function forgetLoginSuccess(): void {
  storage()?.removeItem(LOGIN_AT_KEY);
}

/** 인증 오류를 받았을 때 부른다. 로그인 직후였으면 안내 표시를 남기고 true */
export function noteAuthError(): boolean {
  const store = storage();
  const loginAt = Number(store?.getItem(LOGIN_AT_KEY) ?? 0);
  store?.removeItem(LOGIN_AT_KEY);
  if (!loginAt || Date.now() - loginAt > LOGIN_LOST_WINDOW) return false;
  store?.setItem(LOGIN_LOST_KEY, '1');
  return true;
}

/** 로그인 화면에 안내를 보일지 */
export function isLoginLost(): boolean {
  return storage()?.getItem(LOGIN_LOST_KEY) === '1';
}

export function clearLoginLost(): void {
  storage()?.removeItem(LOGIN_LOST_KEY);
}
