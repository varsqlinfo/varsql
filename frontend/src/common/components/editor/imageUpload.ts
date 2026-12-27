import { t } from '@/common/i18n';
import { getContextPath } from '@/common/utils/context-path';
import { request } from '@/http/axios';

/** 본문에 넣을 수 있는 그림 형식 */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
/** 그림 한 장의 최대 크기(5MB) */
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** 서버가 준 그림 id(yyyyMM + 파일 id) */
const IMAGE_ID = /^\d{6}[\w-]+$/;

/** 그림 id → 본문에 넣을 주소({컨텍스트 경로}/api/files/images/{id}). 서버는 이 모양의 주소만 본문에 남긴다 */
export function boardImageUrl(imageId: string): string {
  return `${getContextPath()}/api/files/images/${imageId}`;
}

/** 올릴 수 없는 그림이면 이유를 돌려준다 */
export function imageUploadError(file: { type: string; size: number }): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return t('PNG, JPG, GIF, WEBP 그림만 넣을 수 있습니다.');
  if (file.size > IMAGE_MAX_BYTES) return t('그림은 한 장에 {0}MB 까지 넣을 수 있습니다.', IMAGE_MAX_BYTES / 1024 / 1024);
  return null;
}

/**
 * 편집기에 붙여넣거나 끌어다 놓은 그림을 서버에 올리고(POST /api/files/images) 본문에 넣을 주소를 돌려준다.
 * 본문에 data: 주소로 넣으면 서버가 지우므로 파일로 올린다.
 */
export async function uploadBoardImage(file: Blob, fileName: string): Promise<string> {
  const invalid = imageUploadError(file);
  if (invalid) throw new Error(invalid);
  const data = new FormData();
  data.append('file', file, fileName);
  const result = await request({ url: '/files/images', method: 'post', data });
  const imageId = String((result.item as { fileContId?: string } | undefined)?.fileContId ?? '');
  if (!IMAGE_ID.test(imageId)) throw new Error(t('그림을 올리지 못했습니다.'));
  return boardImageUrl(imageId);
}
