/* ListGrid(@daracl/grid) 의 높이 계산. 값은 화면에서 잰 grid 기본 스타일의 높이다(2026-12-29) */

/** toolbar(ListGrid 가 38 로 지정) */
const TOOLBAR_HEIGHT = 38;
/** 열 제목 줄 */
const HEADER_HEIGHT = 28;
/** 본문 한 행 */
const ROW_HEIGHT = 26;
/** 페이지 이동 줄 */
const FOOTER_HEIGHT = 35;
/** 본문 영역 테두리 */
const BORDER_HEIGHT = 1;
/** 가로 스크롤 막대(열 너비 합이 grid 보다 넓을 때 본문 아래에 생긴다) */
const SCROLLBAR_HEIGHT = 12;

interface GridHeightOptions {
  /** 검색 / 조건 / 버튼 줄이 있는지(기본 있음) */
  toolbar?: boolean;
  /** 페이지 이동 줄이 있는지(서버 조회면 있음. 기본 있음) */
  footer?: boolean;
  /** 열이 많아 가로 스크롤 막대가 생기는 grid 인지(기본 아님) */
  scrollX?: boolean;
  /** 본문 한 행의 높이(ListGrid 의 rowHeight 와 같은 값. 기본은 grid 기본 26) */
  rowHeight?: number;
}

/** 관리자 화면 목록 : 한 페이지 15건, 행 높이 32 */
export const ADMIN_PAGE_SIZE = 15;
export const ADMIN_ROW_HEIGHT = 32;

/** 관리자 화면 목록의 높이(15건이 세로 스크롤 없이 보인다) */
export function adminGridHeight(options: Omit<GridHeightOptions, 'rowHeight'> = {}): number {
  return listGridHeight(ADMIN_PAGE_SIZE, { ...options, rowHeight: ADMIN_ROW_HEIGHT });
}

/** 행 수만큼이 세로 스크롤 없이 딱 보이는 ListGrid 높이(px) */
export function listGridHeight(rows: number, { toolbar = true, footer = true, scrollX = false, rowHeight = ROW_HEIGHT }: GridHeightOptions = {}): number {
  return (toolbar ? TOOLBAR_HEIGHT : 0) + HEADER_HEIGHT + rows * rowHeight + BORDER_HEIGHT + (scrollX ? SCROLLBAR_HEIGHT : 0) + (footer ? FOOTER_HEIGHT : 0);
}
