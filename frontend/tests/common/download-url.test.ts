import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadUrl } from '@/http/download';

describe('downloadUrl', () => {
  afterEach(() => vi.restoreAllMocks());

  it('화면 주소를 바꾸지 않고 download 링크로 받는다(이탈 확인이 뜨지 않게)', () => {
    const before = window.location.href;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    downloadUrl('/varsql/api/file/download?fileId=F1');
    const link = click.mock.contexts[0] as HTMLAnchorElement | undefined;
    expect(link?.getAttribute('href')).toBe('/varsql/api/file/download?fileId=F1');
    expect(link?.hasAttribute('download')).toBe(true);
    expect(window.location.href).toBe(before);
    // 쓰고 난 링크는 남기지 않는다
    expect(document.querySelector('a[download]')).toBeNull();
  });
});
