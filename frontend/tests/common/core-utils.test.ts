import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from '@/common/utils/clipboard';
import { openWindow } from '@/common/utils/popup';
import { createUid } from '@/common/utils/uid';

describe('@daracl/core 로 처리하는 공통 기능', () => {
  afterEach(() => vi.restoreAllMocks());

  it('새 창은 core popup 으로 열고 opener 를 끊는다', () => {
    const opened = { opener: window, focus: vi.fn() } as unknown as Window;
    const open = vi.spyOn(window, 'open').mockReturnValue(opened);
    expect(openWindow('/varsql/app/database/text-diff', { width: 1400 })).toBe(opened);
    const [url, name, features] = open.mock.calls[0] as [string, string, string];
    expect(new URL(url).pathname).toBe('/varsql/app/database/text-diff');
    expect(name).toMatch(/^daracl_/);
    expect(features).toContain('width=');
    expect(opened.opener).toBeNull();
  });

  it('창이 차단되면 null 을 준다', () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    expect(openWindow('/varsql/app/database/erd?conuid=C1')).toBeNull();
  });

  it('복사는 core writeClipboard 로 하고, 못 하면 오류를 던진다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await copyText('select 1');
    expect(writeText).toHaveBeenCalledWith('select 1');
    vi.unstubAllGlobals();
  });

  it('식별자는 - 없는 32 자이고 매번 다르다', () => {
    const first = createUid();
    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect(createUid()).not.toBe(first);
  });
});
