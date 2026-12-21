import { useSyncExternalStore } from 'react';

/** CSS 미디어 쿼리 일치 여부(창 크기가 바뀌면 다시 그린다) */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => true,
  );
}

/** 데스크톱 화면 기준 너비(Tailwind lg). 이 너비 이상은 반응형 없이 데스크톱 화면 그대로 보인다 */
export const DESKTOP_QUERY = '(min-width: 1024px)';

export function useIsDesktop() {
  return useMediaQuery(DESKTOP_QUERY);
}
