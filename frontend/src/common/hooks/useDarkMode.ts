import { useSyncExternalStore } from 'react';

function isDark() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

/** html 의 class 가 바뀌면 알린다 */
function subscribeDark(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

/**
 * 화면(본문) 테마(html.dark)를 따른다. MainLayout 이 테마를 바꾸면 다시 그린다.
 * 그린 뒤 감시를 붙이기 전에 테마가 바뀐 경우도 놓치지 않도록 useSyncExternalStore 로 읽는다.
 */
export function useDarkMode(): boolean {
  return useSyncExternalStore(subscribeDark, isDark, () => false);
}

/** 사용자 테마(상단 바와 SQL 작업 화면 밖의 화면)를 기억하는 이름 */
export const USER_THEME_KEY = 'varsql.theme';

/** 사용자 메뉴에서 고른 테마 */
export function readUserTheme(): 'light' | 'dark' {
  try {
    return localStorage.getItem(USER_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** 화면(본문) 테마를 정해 달라는 이벤트(MainLayout 이 받는다). detail: light | dark | null(사용자 테마로) */
export const THEME_EVENT = 'varsql:theme';

/**
 * 본문 테마 정하기(SQL 작업 화면: 보고 있는 DB 의 도구 > 테마설정 값). null 이면 사용자 테마로 돌아간다.
 * 상단 바는 늘 사용자 테마다.
 */
export function requestTheme(theme: 'light' | 'dark' | null) {
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }));
}
