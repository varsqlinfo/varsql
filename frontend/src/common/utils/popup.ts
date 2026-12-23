import { popup } from '@daracl/core/utils';

/**
 * 새 창(팝업) 열기 — @daracl/core 의 popup 을 쓴다. 화면의 새 창은 모두 이 함수로 연다.
 * 사용자 클릭 처리 안에서 불러야 한다. 차단되면 null.
 * width 를 주지 않으면 core 기본 크기(가로 1050)로 연다. 연 창에서 이 창(opener)에는 접근하지 못하게 한다.
 */
export function openWindow(url: string, options: { name?: string; width?: number } = {}): Window | null {
  const width = options.width ? Math.min(options.width, Math.max(400, (window.screen?.availWidth ?? options.width) - 40)) : undefined;
  return popup(url, {
    name: options.name,
    viewOption: width ? `width=${width}` : undefined,
    noopener: true,
  });
}
