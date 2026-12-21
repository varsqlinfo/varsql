import { describe, expect, it } from 'vitest';
import { pageNumbers } from '@/common/components/Paginator';
import { fileExtension, formatDateTime, formatFileSize } from '@/common/utils/format';

describe('표시 형식', () => {
  it('파일 크기', () => {
    expect(formatFileSize(null)).toBe('');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(20 * 1024 * 1024)).toBe('20 MB');
  });

  it('날짜: 서버가 이미 맞춘 문자열은 그대로, ISO 는 변환', () => {
    expect(formatDateTime('2026-12-20 09:02:39')).toBe('2026-12-20 09:02:39');
    expect(formatDateTime('2026-12-20T09:02:39')).toBe('2026-12-20 09:02:39');
    expect(formatDateTime(null)).toBe('');
  });

  it('확장자', () => {
    expect(fileExtension('a.b.SQL')).toBe('sql');
    expect(fileExtension('noext')).toBe('');
  });

  it('페이지 번호는 10개 묶음', () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(12, 25)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(pageNumbers(21, 25)).toEqual([21, 22, 23, 24, 25]);
    expect(pageNumbers(1, 0)).toEqual([]);
  });
});
