import { t } from '@/common/i18n';
import { unwrapApiResult } from './api-result';
import { getCommonHeaders, rawRequest, toForm } from './axios';

/** Content-Disposition 에서 파일 이름 꺼내기(filename*=UTF-8'' 우선) */
export function dispositionFileName(header: string | null | undefined, fallback: string): string {
  if (!header) return fallback;
  const star = header.match(/filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/);
  if (star) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''));
    } catch {
      return star[1];
    }
  }
  const plain = header.match(/filename\s*=\s*"?([^";]+)"?/i);
  if (!plain) return fallback;
  try {
    return decodeURIComponent(plain[1].trim());
  } catch {
    return plain[1].trim();
  }
}

/** 받은 Blob 을 파일로 저장 */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * POST 로 파일 받기(기존 VARSQL.req.download). 서버가 오류를 JSON 으로 주면 ApiError 를 던진다.
 * url 은 /api 아래 경로(예: /databases/{conuid}/export/ddl/download)
 */
export async function postDownload(url: string, params: Record<string, unknown>, fallbackName = 'download'): Promise<string> {
  const response = await rawRequest.request<Blob>({
    baseURL: import.meta.env.VITE_BASE_URL,
    url,
    method: 'post',
    data: toForm(params),
    responseType: 'blob',
    headers: getCommonHeaders(),
    validateStatus: () => true,
  });
  const type = String(response.headers['content-type'] ?? '');
  if (type.includes('application/json') || response.status >= 400) {
    const text = await response.data.text();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      body = { header: { status: response.status, resultCode: response.status, resultMessage: text.slice(0, 200) } };
    }
    // 성공 JSON 이면 그대로 두고(호출한 쪽이 처리), 실패면 ApiError
    unwrapApiResult(body, response.status);
    throw new Error(t('파일을 받지 못했습니다.'));
  }
  const fileName = dispositionFileName(String(response.headers['content-disposition'] ?? ''), fallbackName);
  saveBlob(response.data, fileName);
  return fileName;
}

/** 서버가 준 옛 다운로드 주소(/file/download?contId=&fileId=)에서 fileId 꺼내기 */
export function fileIdFromUrl(url: unknown): string | null {
  const match = String(url ?? '').match(/[?&]fileId=([^&#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}
