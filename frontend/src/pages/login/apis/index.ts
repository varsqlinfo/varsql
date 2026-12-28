import type { LoginUser } from '@/common/types/user';
import { getContextUrl } from '@/common/utils/context-path';
import { request, toForm } from '@/http/axios';

/** 추가 인증(OTP)에서 보내는 동작 : 인증 앱 코드 / 등록 확인 / 메일 보내기 / 메일 코드 / 복구 코드 / 메일 코드로 확인 뒤 인증 앱 다시 등록 */
export type OtpAction = 'app' | 'confirm' | 'send' | 'email' | 'recovery' | 'enroll';

export interface LoginParams {
  uid: string;
  password: string;
  rememberMe?: boolean;
  otpAction?: OtpAction;
  otpCode?: string;
}

/**
 * 비밀번호는 맞았고 추가 인증(OTP)이 남았을 때의 응답(백엔드 LoginOtpService.Next).
 * otpStatus : REQUIRED(코드 입력), SETUP(인증 앱 등록 — setupKey), UNAVAILABLE(쓸 수 있는 수단 없음), SENT(메일 보냄),
 * SEND_FAILED(메일 발송 실패), RATE_LIMIT(메일 발송 제한), INVALID(코드 틀림), LOCKED(잠김)
 */
export interface OtpNext {
  otpStatus: 'REQUIRED' | 'SETUP' | 'UNAVAILABLE' | 'SENT' | 'SEND_FAILED' | 'RATE_LIMIT' | 'INVALID' | 'LOCKED';
  emailAvailable: boolean;
  appAvailable: boolean;
  /** 등록한 인증 앱을 메일 코드로 본인 확인한 뒤 바꿀 수 있다 */
  canEnroll: boolean;
  /** 인증 앱에 넣을 키(Base32). SETUP 일 때만 온다 */
  setupKey: string | null;
}

/** 로그인에 성공한 사용자. 인증 앱 등록을 막 마쳤으면 복구 코드를 이번 한 번만 함께 받는다 */
export type LoggedInUser = LoginUser & { recoveryCodes?: string[] };

export type LoginResult = LoggedInUser | OtpNext;

/** 추가 인증이 남은 응답인지 */
export function isOtpNext(result: LoginResult): result is OtpNext {
  return 'otpStatus' in result;
}

/**
 * 로그인(Spring Security form login, POST /login_check).
 * 성공하면 로그인 사용자 정보, 추가 인증(OTP)이 남았으면 다음에 할 일(OtpNext)을 돌려준다.
 * 추가 인증 단계에서도 아이디 · 비밀번호를 함께 보낸다.
 */
export async function login(params: LoginParams): Promise<LoginResult> {
  const result = await request({
    baseURL: '',
    url: getContextUrl('/login_check'),
    method: 'post',
    data: toForm({
      vsql_login_id: params.uid,
      vsql_login_password: params.password,
      varsqlRememberMe: params.rememberMe ? 'true' : undefined,
      otpAction: params.otpAction,
      otpCode: params.otpCode,
    }),
  });
  return result.item as LoginResult;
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
