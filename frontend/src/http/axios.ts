import type { AjaxOptions, AjaxResponse, LoadingOptions } from '@daracl/core';
import type { ApiSuccess } from './api-result';
import { Ajax, AjaxError, Loading } from '@daracl/core';
import { getLang, t } from '@/common/i18n';
import { ApiError, httpStatusMessage, ResultCode, unwrapApiResult } from './api-result';

/*
 * 백엔드 요청 공통 처리. 전송은 @daracl/core 의 Ajax(XHR)로 한다(파일 이름은 이전 그대로 둔다).
 * 작업 중 표시(로딩)는 요청의 loading 옵션으로 켠다 — Ajax 의 loader 를 쓴다.
 */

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

/** 작업 중 표시(로딩) 설정 */
export interface RequestLoading {
  /** 보여 줄 글. 없으면 '처리 중입니다…' */
  content?: string;
  /** 덮을 영역(선택자 / 요소). 없으면 화면 전체 */
  container?: string | HTMLElement;
  /** 취소 버튼(누르면 요청을 끊는다) */
  cancel?: boolean;
  /** 지난 시간(초) 표시 */
  time?: boolean;
}

/** 백엔드 요청 설정 */
export interface RequestConfig {
  url: string;
  method?: 'get' | 'post' | 'put' | 'delete';
  /** /api 앞 주소. 없으면 VITE_BASE_URL */
  baseURL?: string;
  /** query string. null / undefined 값은 보내지 않는다 */
  params?: Record<string, unknown>;
  /** 본문: URLSearchParams(form) · FormData(multipart) · 일반 객체(JSON) */
  data?: unknown;
  headers?: Record<string, string>;
  /** 밀리초. 0 이면 제한 없음 */
  timeout?: number;
  signal?: AbortSignal;
  /**
   * 작업 중 표시. true 면 화면 전체에 기본 글로, 글자를 주면 그 글로 보여 준다.
   * 오래 걸리거나 끝날 때까지 기다려야 하는 작업(내보내기, 가져오기, 저장 등)에 쓴다.
   */
  loading?: boolean | string | RequestLoading;
}

/** 응답을 그대로 받는 요청 설정(파일 받기 등) */
export interface RawRequestConfig extends RequestConfig {
  responseType?: 'json' | 'text' | 'blob' | 'arraybuffer';
  /** 이 상태 코드를 성공으로 본다. 없으면 200 ~ 299 */
  validateStatus?: (status: number) => boolean;
  /** 로딩에 진행률(%)을 보여 준다(파일 올리기 / blob 받기) */
  showProgress?: boolean;
}

/** 요청 하나가 끝났을 때 알리는 값(연동 테스트의 기록용) */
export interface RequestTrace {
  config: RawRequestConfig & { baseURL: string };
  status: number | undefined;
  data: unknown;
}
let requestObserver: ((trace: RequestTrace) => void) | null = null;
/** 모든 요청의 결과를 받아 본다(연동 테스트). null 이면 끈다 */
export function setRequestObserver(observer: ((trace: RequestTrace) => void) | null): void {
  requestObserver = observer;
}

// X-Client-Type 은 Ajax 의 기본 헤더인데 백엔드가 쓰지 않으므로 보내지 않는다(빈 값은 보내지 않는다)
const ajax = Ajax.create({ headers: { 'X-Client-Type': '' } });

/** query string(axios 와 같은 모양: null / undefined 는 빼고, 배열은 key[]=, 객체는 JSON) */
export function serializeParams(params: Record<string, unknown>): string {
  const parts: string[] = [];
  const add = (key: string, value: unknown) => {
    const text = value instanceof Date ? value.toISOString() : typeof value === 'object' ? JSON.stringify(value) : String(value);
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(text)}`);
  };
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) value.filter((item) => item !== undefined && item !== null).forEach((item) => add(`${key}[]`, item));
    else add(key, value);
  });
  return parts.join('&');
}

function joinUrl(baseURL: string, url: string): string {
  if (!baseURL || /^[a-z][a-z\d+.-]*:\/\//i.test(url)) return url;
  return `${baseURL.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
}

/** loading 옵션 → Ajax 의 loader 옵션 */
function loaderOptions(loading: RequestConfig['loading']): Pick<AjaxOptions, 'enableLoader' | 'loaderContainer' | 'loaderOption'> {
  if (!loading) return { enableLoader: false };
  const setting: RequestLoading = typeof loading === 'object' ? loading : { content: typeof loading === 'string' ? loading : undefined };
  const loaderOption: LoadingOptions = {
    content: setting.content ?? t('처리 중입니다…'),
    // 화면 테마(html.dark)를 따른다
    theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
    enableTime: setting.time ?? false,
    enableCancelButton: setting.cancel ?? false,
  };
  return { enableLoader: true, loaderContainer: setting.container ?? 'body', loaderOption };
}

/**
 * 작업 중 표시를 보여 주는 가장 짧은 시간(ms).
 * 금방 끝나는 작업은 표시가 눈에 보이기도 전에 사라져서 "아무 표시가 없다" 로 보인다.
 */
export const LOADING_MIN_MS = 500;

/**
 * 작업 중 표시를 LOADING_MIN_MS 만큼은 남겨 둔다.
 * Ajax 의 loader 와 같은 영역에 Loading 을 하나 더 걸어 둔다(같은 영역의 Loading 은 한 화면을 함께 쓰고, 모두 끝나야 사라진다).
 * 돌려주는 함수를 부르면 남은 시간 뒤에 지운다.
 */
function keepLoader(loader: ReturnType<typeof loaderOptions>): () => void {
  if (!loader.enableLoader || !loader.loaderContainer) return () => undefined;
  const started = Date.now();
  const keeper = new Loading(loader.loaderContainer, { ...loader.loaderOption, requestCount: 0 });
  return () => {
    window.setTimeout(() => keeper.hide(), Math.max(0, LOADING_MIN_MS - (Date.now() - started)));
  };
}

/** Ajax 로 보낸다. 공통 헤더를 붙이고 끝나면 requestObserver 에 알린다 */
async function send<T>(config: RawRequestConfig): Promise<AjaxResponse<T>> {
  const baseURL = config.baseURL ?? import.meta.env.VITE_BASE_URL ?? '';
  const trace = (status: number | undefined, data: unknown) => requestObserver?.({ config: { ...config, baseURL }, status, data });
  const loader = loaderOptions(config.loading);
  const releaseLoader = keepLoader(loader);
  try {
    const response = await ajax.request<T>({
      url: joinUrl(baseURL, config.url),
      method: (config.method ?? 'get').toUpperCase(),
      params: config.params,
      paramsSerializer: serializeParams,
      data: config.data,
      headers: { ...getCommonHeaders(), ...config.headers },
      timeout: config.timeout && config.timeout > 0 ? config.timeout : -1,
      signal: config.signal,
      responseType: config.responseType ?? 'json',
      validateStatus: config.validateStatus,
      showProgress: config.showProgress,
      ...loader,
    });
    trace(response.status, response.data);
    return response;
  } catch (error) {
    if (error instanceof AjaxError) trace(error.status || undefined, error.response?.data);
    throw error;
  } finally {
    releaseLoader();
  }
}

function toApiError(error: unknown): ApiError {
  if (!(error instanceof AjaxError)) return new ApiError(httpStatusMessage(undefined, (error as Error)?.message ?? ''), { resultCode: ResultCode.ERROR }, null);
  const status = error.status || undefined;
  if (error.type === 'http' || error.type === 'parse') {
    // 백엔드가 HTTP 오류 상태로 ResponseResult 를 내려준 경우(로그인 실패 401 등) 그 header 를 쓴다.
    // JSON 이 아닌 응답(parse)은 'VarSQL API 응답이 아닙니다' 로 알린다
    const data = error.type === 'parse' ? error.responseText : error.response?.data;
    try {
      unwrapApiResult(data, status);
    } catch (apiError) {
      if (apiError instanceof ApiError && (error.type === 'parse' || (apiError.header.resultCode != null && data && typeof data === 'object' && 'header' in data))) {
        return apiError;
      }
    }
  }
  const message = error.type === 'abort' ? 'canceled' : error.type === 'network' ? 'Network Error' : error.message;
  const resultCode = status === 401 ? ResultCode.LOGIN_INVALID : (status ?? ResultCode.ERROR);
  return new ApiError(httpStatusMessage(status, message), { resultCode }, null, status);
}

/** API 요청이 정상 처리될 때마다 window 에 보내는 이벤트 */
export const API_SUCCESS_EVENT = 'varsql:api-success';

/**
 * 요청 본문 형식은 data 의 타입으로 정한다(varhub 규칙).
 * - URLSearchParams: application/x-www-form-urlencoded (기존 DTO / @RequestParam 바인딩)
 * - FormData: multipart (Content-Type 은 브라우저가 boundary 와 함께 채운다)
 * - 일반 객체: application/json (@RequestBody)
 * 짧은 값은 params(query string)로 보낸다. 작업 중 표시는 loading 으로 켠다.
 */
export async function request(config: RequestConfig): Promise<ApiSuccess> {
  try {
    const response = await send<unknown>(config);
    const result = unwrapApiResult(response.data, response.status);
    // 서버와 통신이 된다는 신호(끊긴 실시간 알림 연결을 다시 잇는 데 쓴다)
    window.dispatchEvent(new Event(API_SUCCESS_EVENT));
    return result;
  } catch (error) {
    const apiError = error instanceof ApiError ? error : toApiError(error);
    if (apiError.isAuthError) authErrorHandler?.();
    throw apiError;
  }
}

/**
 * 화면을 떠날 때(pagehide) 보내는 POST 요청. 응답은 받지 않는다.
 * 떠나는 화면의 일반 요청은 브라우저가 끊어 버리므로, 화면이 사라져도 끝까지 보내는 fetch keepalive 를 쓴다.
 */
export function sendOnLeave(config: Pick<RequestConfig, 'url' | 'baseURL'> & { data: URLSearchParams }): void {
  const baseURL = config.baseURL ?? import.meta.env.VITE_BASE_URL ?? '';
  try {
    void fetch(joinUrl(baseURL, config.url), { method: 'POST', body: config.data, headers: getCommonHeaders(), credentials: 'same-origin', keepalive: true }).catch(() => undefined);
  } catch {
    // 보내지 못해도 서버의 감시가 정리한다
  }
}

/**
 * 응답 처리 없이 그대로 받는 요청(파일 받기 등). 실패는 ApiError 로 바꿔 던진다.
 * 응답 헤더 이름은 소문자다.
 */
export async function rawRequest<T = unknown>(config: RawRequestConfig): Promise<{ data: T; status: number; headers: Record<string, string> }> {
  try {
    const response = await send<T>(config);
    const headers = Object.fromEntries(Object.entries(response.headers ?? {}).map(([key, value]) => [key.toLowerCase(), value]));
    return { data: response.data, status: response.status, headers };
  } catch (error) {
    // JSON 이 아닌 응답도 그대로 돌려준다(상태 코드를 가리지 않는 요청이 본문을 직접 본다)
    if (error instanceof AjaxError && error.type === 'parse') {
      const headers = Object.fromEntries(Object.entries(error.response?.headers ?? {}).map(([key, value]) => [key.toLowerCase(), value]));
      return { data: error.responseText as T, status: error.status, headers };
    }
    throw error instanceof ApiError ? error : toApiError(error);
  }
}

/** form 파라미터 만들기. undefined / null 값은 보내지 않는다 */
export function toForm(values: Record<string, unknown>): URLSearchParams {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    params.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  });
  return params;
}
