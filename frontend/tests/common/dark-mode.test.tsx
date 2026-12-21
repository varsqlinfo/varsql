import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { readUserTheme, requestTheme, THEME_EVENT, useDarkMode, USER_THEME_KEY } from '@/common/hooks/useDarkMode';

function Probe() {
  return <p>{useDarkMode() ? 'dark' : 'light'}</p>;
}

describe('테마', () => {
  afterEach(() => {
    document.documentElement.classList.remove('dark');
    localStorage.removeItem(USER_THEME_KEY);
  });

  it('useDarkMode 는 본문 테마(html.dark)를 따르고 바뀌면 다시 그린다', async () => {
    render(<Probe />);
    expect(screen.getByText('light')).toBeTruthy();
    await act(async () => {
      document.documentElement.classList.add('dark');
      await Promise.resolve();
    });
    expect(screen.getByText('dark')).toBeTruthy();
    await act(async () => {
      document.documentElement.classList.remove('dark');
      await Promise.resolve();
    });
    expect(screen.getByText('light')).toBeTruthy();
  });

  it('사용자 테마는 따로 기억한다(없으면 light)', () => {
    expect(readUserTheme()).toBe('light');
    localStorage.setItem(USER_THEME_KEY, 'dark');
    expect(readUserTheme()).toBe('dark');
  });

  it('requestTheme 는 본문 테마를 정하고, null 이면 사용자 테마로 돌린다', () => {
    const seen: unknown[] = [];
    const onTheme = (event: Event) => seen.push((event as CustomEvent).detail);
    window.addEventListener(THEME_EVENT, onTheme);
    requestTheme('dark');
    requestTheme(null);
    window.removeEventListener(THEME_EVENT, onTheme);
    expect(seen).toEqual(['dark', null]);
  });
});
