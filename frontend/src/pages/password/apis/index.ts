import { request, toForm } from '@/http/axios';

/** EMAIL: 메일로 재설정, MANAGER: 관리자에게 초기화 요청 */
export type PasswordResetMode = 'EMAIL' | 'MANAGER';

export async function fetchResetMode(): Promise<PasswordResetMode> {
  const result = await request({ url: '/auth/password/reset-mode', method: 'get' });
  return result.item === 'EMAIL' ? 'EMAIL' : 'MANAGER';
}

/** 재설정 메일 보내기. 아이디 / 이메일이 맞지 않으면 ApiError(NOT_FOUND) */
export async function sendResetMail(uid: string, uemail: string): Promise<void> {
  await request({ url: '/auth/password/reset-mail', method: 'post', data: toForm({ uid, uemail }) });
}

/** 재설정 토큰이 유효한지(발급 후 1일) */
export async function checkResetToken(token: string): Promise<boolean> {
  const result = await request({ url: '/auth/password/token-check', method: 'get', params: { token } });
  return result.item === true;
}

/** 재설정 결과(백엔드 body.item): success, token(토큰 오류), password(확인 비밀번호 불일치) */
export type ResetPasswordResult = 'success' | 'token' | 'password';

export async function resetPassword(token: string, upw: string, confirmUpw: string): Promise<ResetPasswordResult> {
  const result = await request({ url: '/auth/password/reset', method: 'post', data: toForm({ token, upw, confirmUpw }) });
  return result.item as ResetPasswordResult;
}
