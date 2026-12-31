import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FullscreenButton } from '@/layouts/FullscreenButton';

/** 브라우저의 전체 화면 상태를 흉내 낸다 */
function mockFullscreen() {
  let element: Element | null = null;
  const change = (next: Element | null) => {
    element = next;
    document.dispatchEvent(new Event('fullscreenchange'));
  };
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => element });
  const request = vi.fn(async () => change(document.documentElement));
  const exit = vi.fn(async () => change(null));
  document.documentElement.requestFullscreen = request;
  document.exitFullscreen = exit;
  return { request, exit, change };
}

describe('전체 화면 버튼', () => {
  afterEach(() => vi.restoreAllMocks());

  it('누르면 전체 화면으로 바꾸고, 다시 누르면 끝낸다', async () => {
    const { request, exit } = mockFullscreen();
    render(<FullscreenButton />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '전체 화면' }));
    });
    expect(request).toHaveBeenCalledTimes(1);
    const off = screen.getByRole('button', { name: '전체 화면 끝내기' });
    expect(off.getAttribute('aria-pressed')).toBe('true');
    await act(async () => {
      fireEvent.click(off);
    });
    expect(exit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '전체 화면' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('Esc 등으로 전체 화면이 끝나면 버튼도 원래대로 바뀐다', async () => {
    const { change } = mockFullscreen();
    render(<FullscreenButton />);
    await act(async () => change(document.documentElement));
    expect(screen.getByRole('button', { name: '전체 화면 끝내기' })).toBeTruthy();
    await act(async () => change(null));
    expect(screen.getByRole('button', { name: '전체 화면' })).toBeTruthy();
  });
});
