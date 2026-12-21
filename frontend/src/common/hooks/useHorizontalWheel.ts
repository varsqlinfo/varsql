import { useEffect, useRef } from 'react';

/**
 * 가로로 넘치는 영역(탭 줄 등)을 마우스 휠로 좌우 이동한다.
 * 넘치지 않으면 휠을 그대로 둔다. 페이지가 같이 스크롤되지 않게 passive: false 로 막는다.
 */
export function useHorizontalWheel<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const onWheel = (event: WheelEvent) => {
      if (element.scrollWidth <= element.clientWidth) return;
      // 가로 휠(트랙패드)은 브라우저 기본 동작에 맡긴다
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      element.scrollLeft += event.deltaY;
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);
  return ref;
}
