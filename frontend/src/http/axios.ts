import type { AxiosError, AxiosRequestConfig } from 'axios';
import type { ApiSuccess } from './api-result';
import axios from 'axios';
import { getLang } from '@/common/i18n';
import { ApiError, httpStatusMessage, ResultCode, unwrapApiResult } from './api-result';

/** 백엔드 CSRF 쿠키 / 헤더 이름(SecurityConfigurer.CSRF_TOKEN_NAME) */
export const CSRF_NAME = 'varsql_ct';

/** 쿠키에서 CSRF 토큰 값 읽기 */
export function getCsrfToken(): string | undefined {
  const match = document.cookie.match(new RegExp(`(?:^|; )${CSRF_NAME}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

/** 모든 백엔드 요청이 보내는 공통 헤더. 백엔드는 X-Requested-With 를 보고 JSON 으로 응답한다 */
export function getCommonHeaders(): Record<string, string> {
  const token = getCsrfToken();
  return {
    'X-Requested-With': 'XMLHttpRequest',
    'Accept-Language': getLang(),
    ...(token ? { [CSRF_NAME]: token } : {}),
  };
}

/** 인증 오류(401/440)를 받았을 때 부를 함수. 사용자 저장소가 등록한다(순환 참조 방지) */
let authErrorHandler: (() => void) | null = null;
export function setAuthErrorHandler(handler: (() => void) | null): void {
  authErrorHandler = handler;
}

const instance = axios.create({
  timeout: 0,
  withCredentials: true,
});

instance.interceptors.request.use((config) => {
  Object.entries(getCommonHeaders()).forEach(([key, value]) => {
    config.headers.set(key, value);
  });
  return config;
});

function toApiError(error: AxiosError): ApiError {
  const status = error.response?.status;
  const data = error.response?.data;
  // 백엔드가 HTTP 오류 상태로 ResponseResult 를 내려준 경우(로그인 실패 401 등) 그 header 를 쓴다
  try {
    unwrapApiResult(data, status);
  } catch (apiError) {
    if (apiError instanceof ApiError && apiError.header.resultCode != null && data && typeof data === 'object' && 'header' in data) {
      return apiError;
    }
  }
  const resultCode = status === 401 ? ResultCode.LOGIN_INVALID : (status ?? ResultCode.ERROR);
  return new ApiError(httpStatusMessage(status, error.message), { resultCode }, null, status);
}

/**
 * 요청 본문 형식은 data 의 타입으로 정한다(varhub 규칙).
 * - URLSearchParams: application/x-www-form-urlencoded (기존 DTO / @RequestParam 바인딩)
 * - FormData: multipart (Content-Type 은 브라우저가 boundary 와 함께 채운다)
 * - 일반 객체: application/json (@RequestBody)
 * 짧은 값은 params(query string)로 보낸다.
 */
export async function request(config: AxiosRequestConfig): Promise<ApiSuccess> {
  try {
    const response = await instance.request({ baseURL: import.meta.env.VITE_BASE_URL, ...config });
    return unwrapApiResult(response.data, response.status);
  } catch (error) {
    const apiError = error instanceof ApiError ? error : toApiError(error as AxiosError);
    if (apiError.isAuthError) authErrorHandler?.();
    throw apiError;
  }
}

/** 응답 처리 없이 axios 인스턴스를 그대로 쓰는 요청(파일 다운로드 등) */
export const rawRequest = instance;

/** form 파라미터 만들기. undefined / null 값은 보내지 않는다 */
export function toForm(values: Record<string, unknown>): URLSearchParams {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    params.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  });
  return params;
}
