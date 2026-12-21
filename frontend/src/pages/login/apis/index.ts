import type { LoginUser } from '@/common/types/user';
import { getContextUrl } from '@/common/utils/context-path';
import { request, toForm } from '@/http/axios';

export interface LoginParams {
  uid: string;
  password: string;
  rememberMe?: boolean;
}

/** 로그인(Spring Security form login, POST /login_check). 성공하면 로그인 사용자 정보 */
export async function login(params: LoginParams): Promise<LoginUser> {
  const result = await request({
    baseURL: '',
    url: getContextUrl('/login_check'),
    method: 'post',
    data: toForm({
      vsql_login_id: params.uid,
      vsql_login_password: params.password,
      varsqlRememberMe: params.rememberMe ? 'true' : undefined,
    }),
  });
  return result.item as LoginUser;
}

/** 현재 로그인 사용자 */
export async function fetchMe(): Promise<LoginUser> {
  const result = await request({ url: '/auth/me', method: 'get' });
  return result.item as LoginUser;
}

/** 로그아웃(GET /logout, ajax 이면 JSON 응답) */
export async function logout(): Promise<void> {
  await request({ baseURL: '', url: getContextUrl('/logout'), method: 'get' });
}
