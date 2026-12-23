import { afterEach, describe, expect, it, vi } from 'vitest';
import { openTextDiffWindow, takeTextDiffOriginal, textDiffWindowUrl } from '@/pages/database/workspace/tools/AboutDialogs';

/** 편집기 메뉴의 Diff: 고른 글을 새 창(Text Diff)으로 넘긴다 */
describe('Text Diff 새 창', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('원본 글을 주면 key 를 붙여 열고, 새 창은 그 글을 한 번만 꺼낸다', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue({ focus: () => undefined } as unknown as Window);
    expect(openTextDiffWindow('select 1')).not.toBeNull();
    const url = new URL(String(open.mock.calls[0][0]));
    expect(url.pathname.endsWith('/database/text-diff')).toBe(true);
    const key = url.searchParams.get('key');
    expect(key).toBeTruthy();
    expect(takeTextDiffOriginal(key)).toBe('select 1');
    // 꺼낸 뒤에는 남지 않는다
    expect(takeTextDiffOriginal(key)).toBe('');
    expect(localStorage.length).toBe(0);
  });

  it('원본 글이 없으면 key 없이 연다', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue({ focus: () => undefined } as unknown as Window);
    openTextDiffWindow();
    expect(new URL(String(open.mock.calls[0][0])).search).toBe('');
    expect(textDiffWindowUrl().includes('?')).toBe(false);
  });

  it('창이 차단되면 null 을 돌려주고 넘기려던 글을 지운다', () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    expect(openTextDiffWindow('select 1')).toBeNull();
    expect(localStorage.length).toBe(0);
  });
});
