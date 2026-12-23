import { t } from '@/common/i18n';
import { getMessage } from '@/common/messages';

/** 백엔드 ResponseResult.header (daracl-common) */
export interface ApiResponseHeader {
  status?: number;
  /** 결과 코드(ResultStatusCode / VarsqlAppCode). 200 이면 성공 */
  resultCode?: number;
  messageCode?: string | null;
  resultMessage?: string | null;
  requestId?: string | null;
}

/** 백엔드 ResponseResult.body. 목록은 list(+pagination), 단건은 item. null 필드는 내려오지 않는다 */
export interface ApiResponseBody {
  item?: unknown;
  list?: unknown[] | null;
  pagination?: Pagination | null;
  metadata?: Record<string, unknown> | null;
}

export interface ApiResult {
  header?: ApiResponseHeader | null;
  body?: ApiResponseBody | null;
}

/** 목록 페이징 정보(daracl Pagination). page 는 1부터 */
export interface Pagination {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

/** 결과 코드(daracl ResultStatusCode) */
export const ResultCode = {
  SUCCESS: 200,
  BAD_REQUEST: 400,
  LOGIN_INVALID: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  DUPLICATES: 409,
  PRECONDITION_FAILED: 412,
  DATA_NOT_VALID: 422,
  LOGIN_TIMEOUT: 440,
  ERROR: 500,
} as const;

/** 설치 전(setup 모드) ajax 요청에 백엔드 AppInitFilter 가 내려주는 header.messageCode */
export const SETUP_REQUIRED_MESSAGE_CODE = 'app.setup.required';

/** 백엔드가 성공이 아닌 결과를 돌려준 오류. 화면은 resultCode / body 로 분기할 수 있다 */
export class ApiError extends Error {
  readonly resultCode: number;
  readonly header: ApiResponseHeader;
  readonly body: ApiResponseBody | null;
  readonly httpStatus?: number;

  constructor(message: string, header: ApiResponseHeader, body: ApiResponseBody | null, httpStatus?: number) {
    super(message);
    this.name = 'ApiError';
    this.resultCode = header.resultCode ?? ResultCode.ERROR;
    this.header = header;
    this.body = body;
    this.httpStatus = httpStatus;
  }

  /** 로그인이 필요하거나 세션이 끝난 오류 */
  get isAuthError(): boolean {
    return this.resultCode === ResultCode.LOGIN_INVALID || this.resultCode === ResultCode.LOGIN_TIMEOUT;
  }

  /** 설치가 끝나지 않아 설치 화면으로 가야 하는 오류 */
  get isSetupRequired(): boolean {
    return this.header.messageCode === SETUP_REQUIRED_MESSAGE_CODE;
  }
}

/** header 의 화면 문구: messageCode 문구 → resultMessage → fallback */
export function resolveMessage(header: ApiResponseHeader | null | undefined, fallback: string): string {
  return getMessage(header?.messageCode) || header?.resultMessage || fallback;
}

/** 성공 응답 본문 */
export interface ApiSuccess {
  item: unknown;
  list: unknown[] | null;
  pagination: Pagination | null;
  metadata: Record<string, unknown> | null;
}

/**
 * 백엔드 ResponseResult 를 검사한다. 성공이면 body 를 돌려주고, 아니면 ApiError 를 던진다.
 * 응답 처리(src/http/axios.ts 의 request)와 오류 응답(HTTP 401 등) 처리가 함께 쓴다.
 */
export function unwrapApiResult(data: unknown, httpStatus?: number): ApiSuccess {
  const result = data as ApiResult | null;
  const header = result?.header;

  if (header == null || header.resultCode == null) {
    throw new ApiError(t('VarSQL API 응답이 아닙니다.'), { resultCode: httpStatus ?? ResultCode.ERROR }, null, httpStatus);
  }

  const body = result?.body ?? null;
  if (header.resultCode !== ResultCode.SUCCESS) {
    throw new ApiError(resolveMessage(header, t('요청을 처리하지 못했습니다.')), header, body, httpStatus);
  }

  return {
    item: body?.item,
    list: body?.list ?? null,
    pagination: body?.pagination ?? null,
    metadata: body?.metadata ?? null,
  };
}

/** HTTP 오류 상태(응답 본문이 ResponseResult 가 아닌 경우)의 문구 */
export function httpStatusMessage(status: number | undefined, fallback: string): string {
  switch (status) {
    case 400: return t('요청 오류');
    case 401: return t('로그인이 필요합니다.');
    case 403: return t('접근 권한이 없습니다.');
    case 404: return t('요청 주소 오류');
    case 408: return t('요청 시간 초과');
    case 500: return t('서버 내부 오류');
    case 502: return t('게이트웨이 오류');
    case 503: return t('서비스를 사용할 수 없습니다.');
    case 504: return t('게이트웨이 시간 초과');
    default: return fallback;
  }
}

/** 입력 검사 실패(422)면 서버가 알려 준 필드 이름(body.item), 아니면 null */
export function invalidField(error: unknown): string | null {
  return error instanceof ApiError && error.resultCode === ResultCode.DATA_NOT_VALID && typeof error.body?.item === 'string' ? error.body.item : null;
}
