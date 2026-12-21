/** 화면 표시용 값 변환 */

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** 파일 크기(기존 VARSQL.util.fileDisplaySize) */
export function formatFileSize(size: number | null | undefined): string {
  if (size == null || Number.isNaN(size)) return '';
  let value = size;
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return unit === 0 ? `${value} B` : `${value.toFixed(value >= 10 ? 0 : 1)} ${SIZE_UNITS[unit]}`;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * 백엔드 날짜 값을 'yyyy-MM-dd HH:mm:ss' 로 보여 준다.
 * LocalDateTime(ISO 문자열), Timestamp(밀리초), 이미 형식이 맞춰진 문자열을 모두 받는다.
 */
export function formatDateTime(value: string | number | null | undefined): string {
  if (value == null || value === '') return '';
  if (typeof value === 'string' && !/^\d{4}-\d{2}-\d{2}T/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** 파일 이름의 확장자(소문자, 점 제외) */
export function fileExtension(fileName: string | null | undefined): string {
  if (!fileName) return '';
  const index = fileName.lastIndexOf('.');
  return index < 0 ? '' : fileName.slice(index + 1).toLowerCase();
}
